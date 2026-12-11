import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';

/**
 * The Dokploy install script runs as root on a new server (SERVER.md § 8).
 * The copy in the repo is the one that was read and reviewed; its hash is
 * pinned in the role. An accidental edit (an editor trimming whitespace, a
 * merge) must fail here, not halfway through a rebuild.
 */
const role = 'ops/ansible/roles/dokploy';

describe('dokploy role', () => {
  it('runs exactly the reviewed install script', () => {
    const defaults = readFileSync(`${role}/defaults/main.yml`, 'utf8');
    const pinned = defaults.match(/^dokploy_install_sha256: ([0-9a-f]{64})$/m)?.[1];
    const actual = createHash('sha256')
      .update(readFileSync(`${role}/files/dokploy-install.sh`))
      .digest('hex');
    expect(pinned).toBeDefined();
    expect(actual).toBe(pinned);
  });

  // ADR-085: the one change to Dokploy's script. Comments are skipped: its
  // usage notes show `curl … | sh`, which runs nothing. So is the one line
  // of an error message that gives the same advice, by its exact text.
  it('never pipes a download into a shell', () => {
    const printedAdvice =
      '"Example: curl -sSL https://dokploy.com/install.sh | sudo ADVERTISE_ADDR=192.168.1.100 sh"';
    const code = readFileSync(`${role}/files/dokploy-install.sh`, 'utf8')
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => !line.startsWith('#') && line !== printedAdvice);
    // `| sh`, `| sudo -E bash`, `| /bin/sh`, `bash <(curl …)`, `sh -c "$(curl …)"`.
    const pipeToShell =
      /get\.docker\.com|\|\s*(sudo\b[^|]*?\s)?(\/(usr\/)?bin\/)?(ba|da|z)?sh\b|<\(\s*(curl|wget)\b|\bsh\s+-c\s+["']?\$\(\s*(curl|wget)\b/;
    expect(code.filter((line) => pipeToShell.test(line))).toEqual([]);
  });

  // Strict on the branch's shape on purpose: a newer upstream script has to
  // be re-read and the ADR-085 change made again (the hash test fails too).
  it('stops where Docker is missing', () => {
    const script = readFileSync(`${role}/files/dokploy-install.sh`, 'utf8');
    const branch = script.match(
      /if command_exists docker; then\n\s*step [^\n]*\n\s*ok [^\n]*\n\s*else\n([\s\S]*?)\n\s*fi\n/,
    )?.[1];
    expect(branch).toBeDefined();
    // Unconditional, and the branch's last statement.
    expect(branch).not.toMatch(/^\s*(if|case|while|for)\b|&&|\|\|/m);
    expect(branch?.trimEnd().split('\n').at(-1)?.trim()).toBe('exit 1');
  });

  it('pins a release version, never latest or canary', () => {
    const defaults = readFileSync(`${role}/defaults/main.yml`, 'utf8');
    expect(defaults).toMatch(/^dokploy_version: v\d+\.\d+\.\d+$/m);
  });

  // ADR-094: the unit on the server is ours, not the one the script writes.
  it('installs the boot service and runs it at every boot', () => {
    const tasks = parse(readFileSync(`${role}/tasks/main.yml`, 'utf8')) as Record<
      string,
      Record<string, unknown> | undefined
    >[];
    const copies = tasks.map((t) => t['ansible.builtin.copy']);
    expect(copies).toContainEqual(
      expect.objectContaining({
        src: 'start-stopped-containers',
        dest: '/usr/local/sbin/start-stopped-containers',
        mode: '0755',
      }),
    );
    expect(copies).toContainEqual(
      expect.objectContaining({
        src: 'dokploy-traefik.service',
        dest: '/etc/systemd/system/dokploy-traefik.service',
      }),
    );
    expect(tasks.map((t) => t['ansible.builtin.systemd_service'])).toContainEqual(
      expect.objectContaining({
        name: 'dokploy-traefik.service',
        enabled: true,
        state: 'started',
        daemon_reload: true,
      }),
    );
    // `enabled` adds no docker.service link where Dokploy's script has
    // already enabled the unit, so a task makes it.
    const link = tasks.find((t) => t['ansible.builtin.file']?.state === 'link');
    expect(link).toMatchObject({
      'ansible.builtin.file': {
        src: '/etc/systemd/system/dokploy-traefik.service',
        dest: '/etc/systemd/system/{{ item }}.wants/dokploy-traefik.service',
      },
      loop: ['multi-user.target', 'docker.service'],
    });
    const unit = readFileSync(`${role}/files/dokploy-traefik.service`, 'utf8');
    expect(unit).toMatch(/^ExecStart=\/usr\/local\/sbin\/start-stopped-containers$/m);
    expect(unit).toMatch(/^After=docker\.service origin-lockdown\.service$/m);
    expect(unit).toMatch(/^PartOf=docker\.service$/m);
    expect(unit).toMatch(/^RemainAfterExit=yes$/m);
    expect(unit).toMatch(/^WantedBy=multi-user\.target docker\.service$/m);
    // Longer than the script can take: two waits of 90 tries, 2 s apart.
    expect(Number(unit.match(/^TimeoutStartSec=(\d+)$/m)?.[1])).toBeGreaterThan(360);
  });
});

/** A stand-in for `docker`, as strict as it can be: a filter or a template
 * it doesn't know fails, and so does starting by name (a container's id is
 * `id-<name>`). `containers` holds `<name> <policy> <state> <ok or
 * failed>`, where `failed` means the last start left an error. A file
 * `fails-<what>` holds how many more times that call fails. */
const FAKE_DOCKER = `#!/bin/sh
cd "$FAKE" || exit 9
unexpected() { echo "unexpected: $*" >&2; echo "$*" >> unexpected; exit 9; }
fails() {
  left=$(cat "fails-$1" 2>/dev/null || echo 0)
  [ "$left" -gt 0 ] && echo $((left - 1)) > "fails-$1"
}
case "$1 $2" in
  'network inspect')
    [ "$3" = dokploy-network ] || unexpected "$@"
    if fails network; then exit 1; fi ;;
  'ps -aq')
    if fails ps; then exit 1; fi
    shift 2
    states=
    while [ $# -gt 0 ]; do
      case "$1 $2" in
        '--filter status='*) states="$states \${2#status=}"; shift 2 ;;
        *) unexpected "$@" ;;
      esac
    done
    [ -n "$states" ] || unexpected 'ps -aq with no status'
    for state in $states; do awk -v s="$state" '$3 == s { print "id-" $1 }' containers; done ;;
  'inspect -f')
    [ "$3" = '{{.HostConfig.RestartPolicy.Name}} {{if .State.Error}}failed{{else}}ok{{end}} {{.Id}} {{.Name}}' ] || unexpected "$@"
    if fails inspect; then exit 1; fi
    shift 3
    for id in "$@"; do awk -v id="$id" '"id-" $1 == id { print $2, $4, id, "/" $1 }' containers; done ;;
  'start id-'*)
    if fails "start-\${2#id-}"; then echo "cannot start $2" >&2; exit 1; fi
    awk -v id="$2" '"id-" $1 == id { $3 = "running"; $4 = "ok" } { print }' containers > new && mv new containers ;;
  *) unexpected "$@" ;;
esac
`;

describe('start-stopped-containers', () => {
  const TRIES = 3;
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'start-stopped-'));
    writeFileSync(join(dir, 'docker'), FAKE_DOCKER, { mode: 0o755 });
  });
  afterEach(() => {
    const unexpected = join(dir, 'unexpected');
    const calls = existsSync(unexpected) ? readFileSync(unexpected, 'utf8') : '';
    rmSync(dir, { recursive: true });
    expect(calls).toBe('');
  });

  function run(containers: string[], fails: Record<string, number> = {}) {
    writeFileSync(join(dir, 'containers'), `${containers.join('\n')}\n`);
    for (const [what, times] of Object.entries(fails)) {
      writeFileSync(join(dir, `fails-${what}`), `${times}\n`);
    }
    const { status, stdout, stderr } = spawnSync('sh', [`${role}/files/start-stopped-containers`], {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${dir}:${process.env.PATH}`,
        FAKE: dir,
        TRIES: String(TRIES),
        PAUSE: '0',
      },
      timeout: 10_000,
    });
    const after = readFileSync(join(dir, 'containers'), 'utf8').trim().split('\n');
    return { status, stdout, stderr, after };
  }

  it('starts Traefik, web and worker, and nothing else', () => {
    const { status, stdout, after } = run([
      'dokploy-traefik always exited failed',
      'web unless-stopped exited failed',
      'worker unless-stopped exited failed',
      'migrate no exited failed',
      'ryyvex-db.1.old no exited ok',
      'traefik-old no exited ok',
    ]);
    expect(status).toBe(0);
    expect(stdout).toBe(
      'started dokploy-traefik\nstarted web\nstarted worker\nnothing left to start\n',
    );
    expect(after).toEqual([
      'dokploy-traefik always running ok',
      'web unless-stopped running ok',
      'worker unless-stopped running ok',
      'migrate no exited failed',
      'ryyvex-db.1.old no exited ok',
      'traefik-old no exited ok',
    ]);
  });

  it('does nothing where everything already runs', () => {
    const { status, stdout } = run(['dokploy-traefik always running ok', 'migrate no exited ok']);
    expect(status).toBe(0);
    expect(stdout).toBe('nothing left to start\n');
  });

  // A deploy leaves web and worker `created` while migrate runs, and when it
  // fails. Starting them would run the app on an un-migrated database.
  it('leaves alone a container that has never run', () => {
    const containers = [
      'web unless-stopped created ok',
      'worker unless-stopped created failed',
      'migrate no exited ok',
    ];
    const { status, stdout, after } = run(containers);
    expect(status).toBe(0);
    expect(stdout).toBe('nothing left to start\n');
    expect(after).toEqual(containers);
  });

  // RUNBOOK, "Over live data": web and worker are stopped during a restore.
  it('leaves alone a container stopped by hand', () => {
    const { status, stdout, after } = run([
      'web unless-stopped exited ok',
      'worker unless-stopped exited ok',
      'dokploy-traefik always exited failed',
    ]);
    expect(status).toBe(0);
    expect(stdout).toBe('started dokploy-traefik\nnothing left to start\n');
    expect(after).toEqual([
      'web unless-stopped exited ok',
      'worker unless-stopped exited ok',
      'dokploy-traefik always running ok',
    ]);
  });

  it('fails, starting nothing, when dokploy-network never appears', () => {
    const { status, stderr, after } = run(['dokploy-traefik always exited failed'], {
      network: 99,
    });
    expect(status).toBe(1);
    expect(stderr).toContain('dokploy-network did not appear');
    expect(after).toEqual(['dokploy-traefik always exited failed']);
  });

  it('still has all its tries when dokploy-network appears at the last moment', () => {
    const { status, stdout } = run(['dokploy-traefik always exited failed'], {
      network: TRIES - 1,
      'start-dokploy-traefik': TRIES - 1,
    });
    expect(status).toBe(0);
    expect(stdout).toBe('started dokploy-traefik\nnothing left to start\n');
  });

  it('starts the rest, then fails, when one will not start', () => {
    const { status, stderr, after } = run(
      ['web unless-stopped exited failed', 'dokploy-traefik always exited failed'],
      { 'start-web': 99 },
    );
    expect(status).toBe(1);
    expect(stderr).toContain('could not start: web');
    expect(after).toEqual([
      'web unless-stopped exited failed',
      'dokploy-traefik always running ok',
    ]);
  });

  it.each(['ps', 'inspect'])('tries again when docker %s fails once', (what) => {
    const { status, stdout } = run(['dokploy-traefik always exited failed'], { [what]: 1 });
    expect(status).toBe(0);
    expect(stdout).toBe('started dokploy-traefik\nnothing left to start\n');
  });

  it.each(['ps', 'inspect'])(
    'fails, never reporting success, when docker %s keeps failing',
    (what) => {
      const { status, stdout, stderr } = run(['dokploy-traefik always exited failed'], {
        [what]: 99,
      });
      expect(status).toBe(1);
      expect(stdout).toBe('');
      expect(stderr).toContain('could not list the containers');
    },
  );
});

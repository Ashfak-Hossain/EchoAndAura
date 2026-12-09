import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// ADR-092: the product is Ryyvex now. The old name may stay only where a
// later slice of the move still needs it, or where it is history. Each
// entry below names the slice that removes it; when a slice lands, its
// entries go, and the test fails until they do (an entry that matches
// nothing is stale). Needs a git checkout, as CI has.

/** The old name in any spelling: echoandaura, Echo & Aura, EchoAndAura,
 * echo_and_aura, echo-aura, echo.aura… and in Bangla. An extended regular
 * expression, for git grep. */
const OLD =
  'echo[[:space:]._-]*(&amp;|&|and)?[[:space:]._-]*aura|ইকো[[:space:]]*(অ্যান্ড|&amp;|&)?[[:space:]]*অরা';
/** The same for JavaScript. */
const OLD_JS = new RegExp(OLD.replaceAll('[:space:]', '\\s'), 'i');

type Allowed = {
  /** The slice of the move that removes it (notes/PHASES.md), or why it stays. */
  until: 'R2' | 'R3' | 'R4' | 'R5' | 'kept' | 'history';
  why: string;
  path?: RegExp;
  line?: RegExp;
};

const ALLOWED: Allowed[] = [
  // History, as written at the time.
  {
    until: 'history',
    why: 'ADRs record their time, this one included',
    path: /^docs\/decisions\/\d{3}-/,
  },
  {
    until: 'kept',
    why: 'the changelog says where the old domain goes (it redirects until 2027-09-18)',
    path: /^CHANGELOG\.md$/,
    line: /at echoandaura\.com\)|echoandaura\.com will redirect/,
  },
  {
    until: 'history',
    why: 'the logo change in the changelog',
    path: /^CHANGELOG\.md$/,
    line: /replaces the Echo & Aura$/,
  },
  {
    until: 'kept',
    why: 'the former name, said once',
    path: /^(CHANGELOG\.md|LICENSE|README\.md)$/,
    line: /formerly Echo & Aura|former Echo & Aura/,
  },
  {
    until: 'kept',
    why: 'LICENSE still protects the former names',
    path: /^LICENSE$/,
    line: /"Echo & Aura"|"echo&aura" and "echoandaura"/,
  },
  {
    until: 'kept',
    why: 'moving Terraform state is fiddly; nobody sees the name',
    line: /echoandaura-terraform-state/,
  },
  {
    until: 'kept',
    why: "the laptop's checkout keeps its folder name",
    path: /^tests\/unit\/claude-hooks\.test\.ts$/,
    line: /~\/Development\/echoandaura\//,
  },
  {
    until: 'kept',
    why: "an admin's phone may still list the old entry",
    path: /^src\/app\/admin\/two-factor\/setup\/setup-flow\.tsx$/,
    line: /or the older echoandaura/,
  },

  // R2: AWS.
  {
    until: 'R5',
    why: 'the check proves what is live: the AWS names until R2, the DNS rows until R5',
    path: /^scripts\/infra-check\.ts$/,
  },
  {
    until: 'R2',
    why: 'the off-site bucket',
    path: /^scripts\/restore-drill\.ts$/,
    line: /^export const OFFSITE_BUCKET = /,
  },
  { until: 'R2', why: 'AWS Terraform', path: /^ops\/(terraform\/aws|aws)\// },
  {
    until: 'R2',
    why: 'the AWS CLI profile, renamed with the Terraform providers',
    line: /(--profile[ =]|aws-profile: |'aws-profile': '|AWS_PROFILE(=| \?\? '))echoandaura/,
  },
  {
    until: 'R2',
    why: "the drift role trusts the old repository's subject",
    line: /\/EchoAndAura@1371305158/,
  },

  // R3 and R5: Cloudflare.
  {
    until: 'R5',
    why: 'Cloudflare Terraform (R3 the zone, R5 the rest)',
    path: /^ops\/terraform\/cloudflare\//,
  },
  { until: 'R5', why: 'the gate relay Worker and its route', path: /^relay\/wrangler\.toml$/ },
  { until: 'R5', why: 'the gate relay Worker', line: /echoandaura-relay/ },
  { until: 'R5', why: 'the docs Pages project', line: /echoandaura-docs(?![\w-])/ },
  { until: 'R5', why: 'the Access team domain', line: /echoandaura\.cloudflareaccess\.com/ },

  // R4: the server.
  { until: 'R4', why: "Dokploy's generated names", line: /echoandaura-(db|app|redis)-[a-z0-9]{6}/ },
  {
    until: 'R4',
    why: 'the ssh alias the drill uses',
    path: /^scripts\/restore-drill\.ts$/,
    line: /^const SERVER = /,
  },
  {
    until: 'R4',
    why: "the server check lists Dokploy's containers",
    path: /^\.claude\/commands\/prod-check\.md$/,
    line: /grep -E "echoandaura\|ryyvex\|dokploy"/,
  },
  {
    until: 'R4',
    why: 'the old ssh alias stays guarded until the new server',
    path: /^\.claude\/hooks\/guard-bash\.sh$/,
    line: /^SERVER='\(ryyvex\|echoandaura\|/,
  },
  {
    until: 'R4',
    why: 'the old ssh alias stays guarded until the new server',
    path: /^tests\/unit\/claude-hooks\.test\.ts$/,
    line: /through the old alias/,
  },
];

type Hit = { path: string; line: string };

/** Every matching line and path, in files git tracks or would track. */
function hits(): Hit[] {
  let out = '';
  try {
    // --untracked: a new file counts before it is committed.
    out = execFileSync('git', ['grep', '--untracked', '-I', '-n', '-i', '-E', '--full-name', OLD], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch (error) {
    // git grep exits 1 when nothing matches.
    if ((error as { status?: number }).status !== 1) throw error;
  }
  const lines = out
    .split('\n')
    .filter(Boolean)
    .map((raw) => {
      const [path = '', number = '', ...rest] = raw.split(':');
      return { path, number: Number(number), line: rest.join(':') };
    })
    .filter((hit) => !inHistory(hit.path, hit.number))
    .map(({ path, line }) => ({ path, line }));
  const paths = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
    encoding: 'utf8',
  })
    .split('\n')
    .filter((path) => OLD_JS.test(path))
    .map((path) => ({ path, line: `(the file name) ${path}` }));
  return [...lines, ...paths].filter((hit) => hit.path !== SELF);
}

const SELF = 'tests/unit/old-name.test.ts';

/** Docs keep their `## History` tables as written (ADR-092). */
const historyCache = new Map<string, [number, number][]>();
function inHistory(path: string, number: number): boolean {
  if (!/\.mdx?$/.test(path)) return false;
  let ranges = historyCache.get(path);
  if (!ranges) {
    ranges = historyRanges(readFileSync(path, 'utf8'));
    historyCache.set(path, ranges);
  }
  return inRanges(ranges, number);
}

/** The lines after each `## History` heading, up to the next `## `. */
function historyRanges(markdown: string): [number, number][] {
  const ranges: [number, number][] = [];
  let start: number | undefined;
  markdown.split('\n').forEach((text, i) => {
    if (!text.startsWith('## ')) return;
    if (start !== undefined) ranges.push([start, i]);
    start = /^## History\b/.test(text) ? i + 1 : undefined;
  });
  if (start !== undefined) ranges.push([start, Number.POSITIVE_INFINITY]);
  return ranges;
}

function inRanges(ranges: [number, number][], number: number): boolean {
  return ranges.some(([from, to]) => number > from && number <= to);
}

const allows = (entry: Allowed, hit: Hit) =>
  (!entry.path || entry.path.test(hit.path)) && (!entry.line || entry.line.test(hit.line));

describe('the old name (ADR-092)', () => {
  const found = hits();

  it('appears only where a later slice of the move still needs it', () => {
    const stray = found
      .filter((hit) => !ALLOWED.some((entry) => allows(entry, hit)))
      .map((hit) => `${hit.path}: ${hit.line.trim()}`);
    expect(stray).toEqual([]);
  });

  it('has no stale allowance: each entry still matches something', () => {
    const stale = ALLOWED.filter((entry) => !found.some((hit) => allows(entry, hit))).map(
      (entry) => `${entry.until}: ${entry.why}`,
    );
    expect(stale).toEqual([]);
  });

  it('is found in every spelling', () => {
    for (const spelling of [
      'echoandaura',
      'Echo & Aura',
      'Echo &amp; Aura',
      'EchoAndAura',
      'echo&aura',
      'echo-aura',
      'echoAura',
      'echo_and_aura',
      'echo-and-aura',
      'echo.aura',
      'ইকো অ্যান্ড অরা',
    ])
      expect(spelling, spelling).toMatch(OLD_JS);
    for (const other of ['ryyvex', 'রিভেক্স', 'echo "$x" # an aura'])
      expect(other, other).not.toMatch(OLD_JS);
  });

  it('skips only the History sections of docs', () => {
    expect(inHistory('docs/infra/SERVER.md', 1)).toBe(false);
    expect(inHistory('README.md', 10)).toBe(false);
  });

  it('skips a History section up to the next heading of its level', () => {
    const doc = ['# Page', '## Now', 'a', '## History', 'b', '### 2026', 'c', '## After', 'd'];
    const ranges = historyRanges(doc.join('\n'));
    expect(doc.filter((_, i) => inRanges(ranges, i + 1))).toEqual(['b', '### 2026', 'c']);
  });

  it('skips the old name in the History section of a real page', () => {
    const path = 'docs/infra/SERVER.md';
    const lines = readFileSync(path, 'utf8').split('\n');
    const heading = lines.findIndex((text) => /^## History\b/.test(text)) + 1;
    expect(heading).toBeGreaterThan(0);
    expect(inHistory(path, heading)).toBe(false);
    const skipped = lines.filter((text, i) => inHistory(path, i + 1) && OLD_JS.test(text));
    expect(skipped).not.toEqual([]);
  });
});

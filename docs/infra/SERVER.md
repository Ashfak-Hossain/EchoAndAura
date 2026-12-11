# Production server

Status: ACTIVE · Owner: Evan · Last updated: 2026-12-11

> **The Ryyvex move ([ADR-092](../decisions/092-ryyvex-rename.md)).** R4 built this server (2026-12-10 and 11) and R5 put ryyvex.org live on it (2026-12-11). Still to come: R6, the clean-up, with `SENTRY_DSN` (section 11).

The one VPS that runs ryyvex.org: what it is, how to get in, every
change made to it since the reinstall, and how to check or rebuild each
one. No secret is on this page: the values live in Bitwarden
(organization `ryyvex`, collection `ryyvex-infra`), under the
item names listed in [SECRETS.md](SECRETS.md).

How code reaches the server (images, deploys, rollback) is in
[../DEPLOY.md](../DEPLOY.md); why it is built this way is
[ADR-036](../decisions/036-deployment-dokploy.md).

**Since 2026-10-06 most of this page is code.** The sections below record
what was done by hand and why; the Ansible playbook in `ops/ansible/` now
does it, and checks the live server against it
([ANSIBLE.md](ANSIBLE.md), ADR-063). Which sections are code and which
stay by hand: ANSIBLE.md → What is code, and what stays by hand. Change a
managed setting through the playbook, never over SSH.

---

## The machine

| Item            | Value                                                                                            |
| --------------- | ------------------------------------------------------------------------------------------------ |
| Provider / plan | BengalCloud, "BDIX Compute VPS 1"                                                                |
| Size            | 2 vCPU, 4 GB RAM (3.7 GiB usable), 25 GB NVMe, 2 TB traffic at 1 Gbps on BDIX                    |
| IPv4            | `163.128.216.30`                                                                                 |
| IPv6            | one on `eth0`, in `2001:df4:13c1::/64` (see `ip -6 addr`)                                        |
| OS              | Ubuntu 24.04 LTS (installed 2026-12-10), kernel 6.8                                              |
| Hostname        | `ryyvex`                                                                                         |
| Time zone       | UTC, on purpose: the app converts to Asia/Dhaka itself                                           |
| Panels          | Securednoc (Virtualizor, port 4083): power, console, reinstall. BengalCloud client area: billing |
| Billing         | Monthly, 1,599 BDT. **An unpaid renewal suspends the site.** Next due 2027-01-09                 |
| Bought by       | Raj (the client)                                                                                 |

## Getting in

Only SSH keys work; passwords are refused for every user, root included.

**From a Mac or Linux laptop,** with an entry in `~/.ssh/config`:

```
Host ryyvex
  HostName 163.128.216.30
  User root
  IdentityFile ~/.ssh/ryyvex_vps
  IdentitiesOnly yes
  AddKeysToAgent yes
  UseKeychain yes        # macOS only: the passphrase comes from the Keychain
```

then `ssh ryyvex`. The key is ED25519 with a passphrase
(Bitwarden: `Server: SSH key (Evan)`). The server's host key fingerprints,
to check on a first connection:

- ED25519: `SHA256:uUM9EbSQNPQW9EmdOiDGnR0QJyFIQND8URisMr2D1l0`
- ECDSA: `SHA256:UoVgi436By8yZZeXa0GrOxmKLb+5G5cmnUEYtfvOXPA`
- RSA: `SHA256:NH5U7SiORx1wzTttk9BQyQxz619ccMjP5ZAOWZ4Fjh0`

**Giving someone else access:** they make their own key
(`ssh-keygen -t ed25519 -f ~/.ssh/ryyvex_vps -C "<their-name>"`)
and send you the `.pub` line. Append it to `/root/.ssh/authorized_keys`,
one key per line, with their name as the comment. To remove someone,
delete their line. Never share a private key between people.

**Locked out** (lost key, broken SSH settings): Securednoc panel → the
VPS → **VNC / console**. It is a screen and keyboard attached to the
server, and it takes the root password (Bitwarden: `Server: root password`), because
the SSH rules do not apply there. Fix `authorized_keys` or the file in
`/etc/ssh/sshd_config.d/`, then `systemctl restart ssh`.

---

## What was changed, and why

Everything below was done by hand, in this order, from 2026-09-27, on the
first server. That one died after 2026-11-26; today's was built from this
page on 2026-12-10 ([Rebuilding from scratch](#rebuilding-from-scratch)),
so the older dates are the first server's. Each item says how to check it
still holds. The whole check at once is in
[Verify](#verify).

### 1. Fresh Ubuntu 24.04

Reinstalled from the Securednoc panel (it shipped with 22.04; 24.04 is
supported until 2029). The reinstall also replaced the root password
that had been shared in a screenshot, and installed the SSH key above.
Then every update:

```sh
apt update
DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a apt-get -o Dpkg::Options::=--force-confold full-upgrade -y
reboot                      # the kernel was updated
apt autoremove --purge -y   # removes the old kernel
```

**What the provider's image brings.** After a reinstall the panel runs
its own "recipe" scripts as root; their logs land in `/root`
(`exec_recipe.log`, `recipe_-*.log`). An audit on 2026-09-27 found:

- The only thing the recipes do is start **`qemu-guest-agent`**, the
  helper the panel uses for clean shutdown, showing the IP and resetting
  the root password. Keep it: the provider controls the physical host
  anyway, so it adds no real risk, and without it the panel's emergency
  password reset stops working.
- Five of the six recipe logs predate this server (2025-08 to 2026-05):
  leftovers baked into the provider's image. Harmless, deleted. Treat the
  image as untrusted and check it after any reinstall.
- `/root/.ssh/authorized_keys` held exactly one key (ours), and `root`
  was the only account with a login shell.

**Check after any reinstall:**

```sh
awk '{print $1, $NF}' /root/.ssh/authorized_keys          # only keys you know
awk -F: '$7 ~ /(bash|sh|zsh)$/ {print $1}' /etc/passwd    # only root
```

### 2. SSH: keys only

**Why:** bots try passwords on every public server all day. With
passwords off, there is nothing to guess.

`/etc/ssh/sshd_config.d/00-hardening.conf`:

```
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
```

The name starts with `00-` on purpose. SSH keeps the **first** value it
reads for each setting, files load in alphabetical order, and the image's
`50-cloud-init.conf` sets `PasswordAuthentication yes`. A file named
`99-…` would silently lose.

Also ran `ssh-keygen -A`, which added the missing ED25519 and ECDSA host
keys (the image had RSA only).

**Check:** `sshd -T | grep -Ei '^(passwordauthentication|kbdinteractiveauthentication|permitrootlogin)'`
prints `no`, `no`, `without-password`. From a laptop,
`ssh -o PubkeyAuthentication=no root@163.128.216.30` must fail with
`Permission denied (publickey)`, without asking for a password.

**Changing SSH settings safely:** keep one session open, run
`sshd -t` (syntax check), then `systemctl restart ssh`, and test a new
login from a second window before closing the first.

### 3. Swap: 2 GB, used as a last resort

**Why:** with Dokploy, Postgres, Redis, web and worker sharing 4 GB, a
memory spike with no swap makes the kernel kill a process, possibly
Postgres. With swap it slows down for a moment instead. The image came
with 128 MB.

```sh
swapoff /swapfile && rm /swapfile
fallocate -l 2G /swapfile
chmod 600 /swapfile          # swap can hold anything that was in memory
mkswap /swapfile
swapon /swapfile
echo 'vm.swappiness=10' > /etc/sysctl.d/99-swappiness.conf
sysctl --system
```

`/etc/fstab` already had `/swapfile swap swap defaults 0 0` from the
image, so it switches on at boot.

**On a new server** the playbook creates the swap file only where there is
none. The image's 128 MB one is in the way, so the run stops at the `swap`
role until the first line above has removed it.

**Check:** `swapon --show` shows `/swapfile 2G`; `sysctl vm.swappiness`
is `10`. If `free -h` shows swap in steady use, the server needs more
RAM, not more swap.

### 4. Automatic security updates

**Why:** security fixes (OpenSSL, the kernel, SSH) install every day
without anyone logging in. The image had them **switched off**: the
service was installed, but `/etc/apt/apt.conf.d/20auto-upgrades` said
`"0"`.

`/etc/apt/apt.conf.d/20auto-upgrades`:

```
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
```

Only Ubuntu's security channels are used (`noble-security` and ESM).
**It never reboots by itself.** Kernel fixes wait for a manual `reboot`
at a quiet time, never during a sale or on an event night. The login
message says `*** System restart required ***` when one is waiting.

**Check:** `apt-config dump | grep -E 'Periodic::(Update-Package-Lists|Unattended-Upgrade) '`
shows both `"1"`; `unattended-upgrade --dry-run -v` lists the allowed
origins without errors; `systemctl list-timers apt-daily-upgrade.timer`
shows the next run.

### 5. Hostname and clock

```sh
hostnamectl set-hostname ryyvex
sed -i 's/\bconsole\b/ryyvex/g' /etc/hosts     # the image's name was "console"
echo 'preserve_hostname: true' > /etc/cloud/cloud.cfg.d/99-keep-hostname.cfg
```

The last line stops cloud-init (the provider's first-boot tool) from
renaming the server at the next boot.

The clock was already synced by `systemd-timesyncd`. Certificates,
login sessions, the 20-minute holds and gate scan times all depend on it.

**Check:** `hostname` is `ryyvex`; `timedatectl` shows
`System clock synchronized: yes` and `NTP service: active`.

### 6. Firewall (ufw)

**Why:** only SSH, web traffic and (for now) the Dokploy dashboard may be
reached from the internet. Docker publishes container ports around ufw,
so ufw cannot close 80, 443 or 3000. It still matters: it blocks
everything Docker does not publish itself, including Docker Swarm's
management ports (2377, 7946, 4789), which listen on the public address
and are only meant for multi-server clusters.

Before this, the server had **no firewall at all** (empty iptables and
nftables, everything accepted), and the image did not include ufw.

```sh
apt install -y ufw          # from apt, not the snap it also suggests
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH           # FIRST: enabling ufw without it locks you out
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 3000/tcp          # the Dokploy dashboard, until it has a domain
ufw enable
```

The 3000 rule was removed again once the dashboard had its domain
(section 9).

**Rule for everything that comes later:** never give a Dokploy database
an "external port". It would be published through Docker, around the
firewall, straight to the internet.

**Check:** `ufw status verbose` shows `deny (incoming)` and exactly three
rules: OpenSSH, 80/tcp, 443/tcp (each twice: IPv4 and IPv6). Since
section 20 only OpenSSH is left: the 80/443 rules only ever opened IPv6
(IPv4 web traffic never reaches ufw), and Cloudflare reaches the server
over IPv4.

### 7. Docker log limits

**Why:** Docker keeps every container's log forever by default. On a
25 GB disk, Traefik, Postgres and Dokploy would fill it slowly. Written
**before** Docker was installed, so every container gets it from the
start.

`/etc/docker/daemon.json`:

```json
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" }
}
```

At most 30 MB of logs per container. Our own services set the same limit
in `docker-compose.prod.yml` as well.

**Check:** `docker info --format '{{.LoggingDriver}}'` is `json-file`;
`docker inspect -f '{{.HostConfig.LogConfig}}' <container>` shows
`max-size:10m`.

### 8. Dokploy

**Why:** a dashboard for deploys, logs, restarts, environment variables
and database backups, so running the site doesn't depend on SSH skills
(ADR-036).

Installed with Dokploy's official script, downloaded first and checked
against the copy that was reviewed:

```sh
cd /root
curl -fsSL https://dokploy.com/install.sh -o dokploy-install.sh
sha256sum dokploy-install.sh   # 92749e5fe1678d1a2dc1e5bad193a1e113fcdbee3cf24193fc14ab85765b6b8a on 2026-09-27
bash dokploy-install.sh
```

The script changes over time. On a rebuild, read the new one before
running it, and expect a different hash.

**Today: the Ansible role `dokploy`** ([ANSIBLE.md](ANSIBLE.md)). The
reviewed script is kept in the repo
(`ops/ansible/roles/dokploy/files/dokploy-install.sh`, upstream's of
2026-12-11) and runs only where there is no Dokploy yet, pinned to
`dokploy_version`. The role never upgrades;
when Dokploy has updated itself past the pin, a run says so. To take a
newer script: download it, read the diff, make ADR-085's one change
again, replace the file, update `dokploy_install_sha256` (a unit test
keeps them equal).

**After a reboot, since 2026-12-11
([ADR-094](../decisions/094-start-after-reboot.md)):** Docker can try to
start Traefik, `web` and `worker` before their network exists, and never
tries again. So `dokploy-traefik.service` runs
`/usr/local/sbin/start-stopped-containers` whenever Docker starts: it starts
the containers whose own start failed. One stopped by hand stays stopped.
The role also keeps `/etc/dokploy` writable by root only (755; Dokploy's
older script left it 777). **Check:** `systemctl status dokploy-traefik` is
active, and `journalctl -b -u dokploy-traefik` lists what it started.

**Docker, since 2026-10-26 (ADR-085): the role `docker_engine`**, before
`dokploy`. The script used to install Docker with `curl get.docker.com |
sh`; now Ansible installs it from Docker's apt repository, trusting only
the signing key kept in the repo (fingerprint `9DC8 5822 9FC7 DD38 854A
E2D8 8D81 803C 0EBF CD88`), at 28.5.0, held. Our copy of the script stops
if Docker is missing. The files are the ones `get.docker.com` wrote here
on 2026-09-27, so production did not change.

What it installed:

| Piece              | Version / detail                                       | Notes                                                                           |
| ------------------ | ------------------------------------------------------ | ------------------------------------------------------------------------------- |
| Docker             | 28.5.0, **held** (`apt-mark hold docker-ce …`)         | Automatic updates never change Docker under a running site. Update it by hand.  |
| Docker Swarm       | single node, advertised on the public IP               | Its ports (2377, 7946, 4789) are closed by ufw                                  |
| `dokploy-network`  | overlay network                                        | What `docker-compose.prod.yml` joins                                            |
| `dokploy`          | v0.31.11, a Swarm service, port 3000                   | The dashboard. Updates from its own UI                                          |
| `dokploy-postgres` | Postgres 16, a Swarm service                           | **Dokploy's own settings**, not the app's database. Password is a Docker secret |
| `dokploy-traefik`  | Traefik v3.8.0, a container, ports 80, 443 (TCP + UDP) | The front door: routes domains to containers, gets HTTPS certificates           |

**Traefik is upgraded by hand.** Dokploy's own update doesn't touch it. The
simplest version to take is the one in Dokploy's install script: if someone
changes Traefik's ports or environment in the dashboard, Dokploy starts that
one. A newer one should work too, with `TRAEFIK_VERSION` set on the `dokploy`
service so that Dokploy uses it as well (not tried yet).

First, on the server, with the new version in place of `v3.8.0` here and
below:

```sh
docker pull traefik:v3.8.0
ls -d /root/traefik-before-upgrade     # must say "No such file": else finish the last upgrade
docker inspect dokploy-traefik --format '{{json .Config.Env}} {{json .HostConfig.PortBindings}} {{json .HostConfig.Binds}} {{range $name, $_ := .NetworkSettings.Networks}}{{$name}} {{end}}'
grep -rnE 'options:|clientAuth|caFiles|plugins' /etc/dokploy/traefik/traefik.yml /etc/dokploy/traefik/dynamic/
```

The pull must work. The `inspect` must show nothing beyond the command
below: only `PATH`, the same ports and files, `dokploy-network`. Anything
more has to be added to it. The `grep` prints nothing while we use none of
those features; if it prints something, read the security fixes in the newer
versions first.

Then:

```sh
cp -a /etc/dokploy/traefik /root/traefik-before-upgrade
docker stop dokploy-traefik
docker rename dokploy-traefik traefik-old
docker update --restart=no traefik-old
docker run -d --name dokploy-traefik --restart always --network dokploy-network \
  -v /etc/dokploy/traefik/traefik.yml:/etc/traefik/traefik.yml \
  -v /etc/dokploy/traefik/dynamic:/etc/dokploy/traefik/dynamic \
  -v /var/run/docker.sock:/var/run/docker.sock:ro \
  -p 80:80/tcp -p 443:443/tcp -p 443:443/udp traefik:v3.8.0
docker logs dokploy-traefik    # no errors
```

The site is down for a few seconds. **Check:** `pnpm infra:check` (laptop),
the header test in section 13 and the middleware check in section 21.

**Undo, the same day only:** the cleanup at 23:50 UTC (section 17) deletes
`traefik-old` and its image.

```sh
docker inspect traefik-old >/dev/null && docker rm -f dokploy-traefik
diff -rq /root/traefik-before-upgrade /etc/dokploy/traefik
# Only if that names acme.json or traefik.yml, which the new version changed:
#   cp -a /root/traefik-before-upgrade/. /etc/dokploy/traefik/
docker rename traefik-old dokploy-traefik
docker update --restart=always dokploy-traefik
docker start dokploy-traefik
```

When it works: `docker rm traefik-old` and
`rm -r /root/traefik-before-upgrade` (it holds the certificates' private
keys).

**The owner account is whoever signs up first.** Port 3000 was public as
soon as the script finished, so the account had to be created right away.
Since 2026-10-06 (Ansible slice D) the origin lockdown (section 20) drops
3000 from the internet and starts with Docker's first start, before the
script publishes the port: on a server built by the playbook the
dashboard is never public, even for a minute. Create the account at once
anyway. It was created through an SSH tunnel, so the password never
crossed the internet unencrypted:

```sh
ssh -N -L 3000:localhost:3000 ryyvex    # on the laptop; then open http://localhost:3000
```

Credentials: Bitwarden `Dokploy admin` (password, 2FA backup codes).

**Check:** `docker service ls` shows `dokploy` and `dokploy-postgres` at
`1/1`; `docker ps` shows `dokploy-traefik` up.

### 9. The dashboard's address, and port 3000 closed

The dashboard lives at **https://deploy.ryyvex.org**, the only way
in. GitHub's Deploy workflow calls the same address (`DOKPLOY_URL`).

1. Cloudflare, in Terraform (`ops/terraform/cloudflare/ryyvex.tf` and
   `access.tf`): `A deploy → 163.128.216.30`, proxied; the Access sign-in;
   the WAF rule that keeps Cloudflare's challenges off `/api/*`; SSL
   **Full (strict)** and Always Use HTTPS **off**. See
   [CLOUDFLARE.md](CLOUDFLARE.md). Do this **before** step 2, and test it,
   because Let's Encrypt allows only 5 failed tries an hour:
   `curl -sI http://deploy.ryyvex.org/.well-known/acme-challenge/x` must
   **not** redirect (Traefik's 404 is right), the same over `https://`
   must be refused (403), and `https://deploy.ryyvex.org/` must redirect to
   the Access sign-in.
2. Dokploy → Settings → Web Server → Server Domain:
   `deploy.ryyvex.org`, certificate **Let's Encrypt**, HTTPS on.
   Traefik fetches the certificate and renews it on its own about 30 days
   before expiry. Let's Encrypt's check gets past the Access sign-in on one
   path only ([ADR-093](../decisions/093-certificate-check-through-access.md)).
   `http://` redirects to `https://`. Back up `traefik.yml` first:
   saving here rewrites it. Then run `pnpm ansible check production`: it
   says if a hand edit is lost (sections 13 and 21). On 2026-12-10 both
   survived; Dokploy only spread `trustedIPs` over many lines, which
   Traefik and the check read the same.
3. Port 3000 closed, so the unencrypted direct door is gone:

   ```sh
   docker service update --publish-rm "published=3000,target=3000,mode=host" dokploy
   ufw delete allow 3000/tcp
   ```

   Traefik still reaches the dashboard over Docker's internal network.
   Since 2026-10-06 the origin lockdown (section 20) also drops 3000
   from the internet, so a re-published port is never public either.

**Emergency way in**, if the address breaks (a DNS mistake, a
certificate problem): re-open the port for a moment, use the tunnel,
fix, close it again.

```sh
# on the server
docker service update --publish-add "published=3000,target=3000,mode=host" dokploy
# on the laptop: ssh -N -L 3000:localhost:3000 ryyvex, then http://localhost:3000
# when fixed, on the server
docker service update --publish-rm "published=3000,target=3000,mode=host" dokploy
```

No ufw rule is needed for this: the tunnel arrives from inside the
server, so the origin lockdown (section 20) doesn't stop it either.

**Check** (from a laptop): `nc -z -G 5 163.128.216.30 3000` fails
(closed); `curl -sI https://deploy.ryyvex.org` answers `302` to
Cloudflare Access's sign-in (the dashboard sits behind Access since
section 20), over a valid certificate.

### 10. The app's Postgres and Redis

Created in Dokploy, project **`ryyvex`** (environment `production`),
as Dokploy database services. They are separate from Dokploy's own
Postgres 16, which holds only Dokploy's settings.

| Service  | Internal host (App Name) | Image         | Memory limit | Data volume                | Credentials (Bitwarden)                                      |
| -------- | ------------------------ | ------------- | ------------ | -------------------------- | ------------------------------------------------------------ |
| Postgres | `ryyvex-db-iczwiw`       | `postgres:17` | 1 GiB        | `ryyvex-db-iczwiw-data`    | `Database: Postgres owner`: password, `MIGRATE_DATABASE_URL` |
| Redis    | `ryyvex-redis-xgqgmq`    | `redis:7`     | 256 MiB      | `ryyvex-redis-xgqgmq-data` | `Database: Redis`: password, `REDIS_URL`                     |

- Database `ryyvex`, user `ryyvex`. It is the image's
  `POSTGRES_USER`, so it is a **superuser** and owns every table. Since
  § 19 only migrations and backups use it; the app connects as
  `ryyvex_app`. No extensions are needed.
- Dokploy appends a random suffix to each App Name. The host names above
  are the real ones, and they are what `DATABASE_URL` and `REDIS_URL`
  point at.
- Passwords are 32 letters and digits, with no symbols, because symbols
  like `@`, `/` or `#` break a connection URL.
- **No external port on either.** They are reachable only on
  `dokploy-network`, where web and worker run. An external port would be
  published around the firewall.
- Redis runs as `redis-server --requirepass <password>` (Dokploy's
  default), with Redis's own snapshotting to its volume. A crash can lose
  jobs queued in the last moments: an email that was about to be sent can
  be re-sent from the admin. AOF persistence (`--appendonly yes`) would
  close that gap; it needs a custom Run Command and is not set.
- The volumes survive restarts and redeploys, but not the loss of the
  server. Backups are a separate step.
- `vm.overcommit_memory = 1` in `/etc/sysctl.d/99-redis.conf` (host
  kernel setting, applies to every container). Redis saves its snapshot
  by forking a copy of itself; without this, the kernel can refuse that
  copy when memory looks tight, and the save fails. Redis warns about it
  at startup, and its documentation asks for it on every Redis host.
  **Check:** `sysctl vm.overcommit_memory` prints `1`.

**Check** (on the server): both show `1/1` in `docker service ls`, and
from Dokploy's network:

```sh
docker run --rm --network dokploy-network postgres:17 pg_isready -h ryyvex-db-iczwiw -U ryyvex   # accepting connections
docker run --rm --network dokploy-network redis:7 redis-cli -h ryyvex-redis-xgqgmq ping               # NOAUTH: reachable, and locked
docker service inspect ryyvex-db-iczwiw --format '{{json .Endpoint.Ports}}'                          # null: nothing published
```

### 11. The app (Dokploy Compose)

Dokploy project `ryyvex` → `production` → Compose app
**`ryyvex-app`** (folder on the server:
`/etc/dokploy/compose/ryyvex-app-oypxeh`).

| Setting      | Value                                                                    | Why                                                                                                             |
| ------------ | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Compose Type | Docker Compose (not Stack)                                               | `depends_on: service_completed_successfully` (migrate before web and worker) does not exist in Stack mode       |
| Provider     | Git: `https://github.com/Ashfak-Hossain/ryyvex.git`, branch `main`       | Public repo, so no GitHub connection needed. Dokploy reads only the compose file from it; images come from GHCR |
| Compose Path | `./docker-compose.prod.yml`                                              |                                                                                                                 |
| Autodeploy   | **off**                                                                  | A deploy must come only from GitHub's Deploy workflow, after the images are built and smoke-tested              |
| Compose ID   | in the app's URL (`…/compose/<id>`); Bitwarden `Dokploy deploy (GitHub)` | GitHub's `DOKPLOY_COMPOSE_ID` secret                                                                            |

**Environment tab** (values in Bitwarden; this is the list of names):

| Variable                                                               | From Bitwarden                                                                 |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `DATABASE_URL`                                                         | `Database: Postgres app role` (§ 19)                                           |
| `MIGRATE_DATABASE_URL`                                                 | `Database: Postgres owner`, for the `migrate` service only (§ 19)              |
| `REDIS_URL`                                                            | `Database: Redis`                                                              |
| `SITE_URL`, `BETTER_AUTH_URL`                                          | `https://ryyvex.org` (not secret)                                              |
| `BETTER_AUTH_SECRET`                                                   | `App: BETTER_AUTH_SECRET` (`openssl rand -base64 32`)                          |
| `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`              | `Cloudflare R2 token`                                                          |
| `R2_BUCKET`, `R2_PUBLIC_URL`                                           | `ryyvex-media`, `https://media.ryyvex.org`                                     |
| `AWS_SES_REGION`, `AWS_SES_ACCESS_KEY_ID`, `AWS_SES_SECRET_ACCESS_KEY` | `AWS worker key (SES)` (region `ap-south-1`)                                   |
| `EMAIL_FROM`, `EMAIL_REPLY_TO`                                         | `"ryyvex <tickets@ryyvex.org>"` (quoted: it has a space), `support@ryyvex.org` |
| `MAILER`                                                               | `cloudflare` (not secret; `ses` is the rollback, ADR-057)                      |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_EMAIL_API_TOKEN`                  | `Cloudflare Email token`                                                       |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`                           | `Cloudflare Turnstile`                                                         |
| `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`                               | `Cloudflare Access` (not secret)                                               |
| `RELAY_URL`, `RELAY_SECRET`                                            | `https://relay.ryyvex.org` (not secret), `Gate relay secret`                   |
| `CF_WEB_ANALYTICS_TOKEN`                                               | `pnpm tf:cloudflare output -raw web_analytics_token` (not secret)              |

Left out on purpose: the bKash number, phone and Facebook fallbacks (the
live values are set at `/admin/settings`), and `IMAGE_TAG` (defaults to
`main`; set only to roll back, see [../DEPLOY.md](../DEPLOY.md)). Left out
until R6 of the Ryyvex move: `SENTRY_DSN`.
`docker-compose.prod.yml` decides which service gets which variable; the
SES keys reach the worker only.

Dokploy writes these into a `.env` file in the app's folder at deploy
time, not when they are saved.

**Check** (in the Environment tab): searching for `<` finds only the one
inside `EMAIL_FROM`; anything else is a placeholder never replaced.

### 12. First deploy (2026-09-27)

PR #1 merged into `main` as `bf87d7e` → CI green → Deploy workflow →
Dokploy. About 10½ minutes from merge to running:

| Stage                                   | Time        |
| --------------------------------------- | ----------- |
| CI on `main`                            | 2½ min      |
| Build web (first build, empty cache)    | 2 min 50 s  |
| Build worker (reuses web's build stage) | 2 min 13 s  |
| Smoke test                              | 7 s         |
| Push to GHCR                            | 42 s        |
| Dokploy: pull images, `migrate`, start  | about 2 min |

Result: `migrate` applied every migration to the empty database in
0.6 s and exited 0 (15 tables); then `web` started (health check
`healthy`, `/api/health` `{"ok":true,"database":true,"queue":true}`)
and `worker` started with hold expiry scheduled every minute. Idle memory:
web 126 MB, worker 122 MB. Disk after the first pull: 13 of 25 GB.

The GHCR images must be **public**, so that the server needs no registry
key. New packages start private: the owner's one-time step is in
[../DEPLOY.md](../DEPLOY.md).

On a new server, until the site has its DNS and its domain in Dokploy
(section 13), every Deploy run ends red at "Confirm the running web and worker
revision", after deploying: check on the server instead.

**Check** (on the server):

```sh
docker ps -a --filter name=ryyvex-app-oypxeh --format '{{.Names}}\t{{.Status}}'   # migrate Exited (0); web Up (healthy); worker Up
docker logs ryyvex-app-oypxeh-migrate-1                                     # Migrations up to date
docker exec ryyvex-app-oypxeh-web-1 node -e "fetch('http://127.0.0.1:3000/api/health').then(async r=>console.log(r.status, await r.text()))"
```

### 13. Going public: Cloudflare in front of the site

**Cloudflare zone settings** (checked 2026-09-28, both already correct):

- SSL/TLS encryption mode **Full (strict)**: Cloudflare connects to the
  server over HTTPS and checks its certificate. **Never "Flexible"**:
  Cloudflare would then use plain HTTP, Traefik would redirect to HTTPS,
  and browsers would get "too many redirects".
- **Always Use HTTPS: off.** Let's Encrypt proves domain control by
  fetching a file over plain HTTP; if Cloudflare upgraded that request,
  it would reach Traefik before the certificate exists and issuing would
  fail. Traefik does the HTTP → HTTPS redirect itself, after the challenge.
- HSTS: Cloudflare's setting stays off; the app sends its own header
  since ADR-043 (a year, subdomains included, no preload).

**The site's domain, in Dokploy.** The records are Terraform's
(`ops/terraform/cloudflare/ryyvex.tf`: `@` → `163.128.216.30` and `www`,
both proxied). Apply them first, then check from a laptop, because Let's
Encrypt allows only 5 failed tries an hour:
`curl -sI http://ryyvex.org/.well-known/acme-challenge/x` must answer
Traefik's 404 and **not** redirect.

1. Dokploy → project `ryyvex` → `ryyvex-app` → **Domains** → Add Domain:

   | Field          | Value         |
   | -------------- | ------------- |
   | Service Name   | `web`         |
   | Host           | `ryyvex.org`  |
   | Path           | `/`           |
   | Container Port | `3000`        |
   | HTTPS          | on            |
   | Certificate    | Let's Encrypt |

   Only the bare domain: Cloudflare redirects `www` before it gets here.

2. **Deploy** the app. The domain becomes labels on the `web` container, so
   it does nothing until then. Traefik fetches the certificate by itself.

**Check** (from a laptop): `curl -s https://ryyvex.org/api/health` answers
with everything `true`. Cloudflare's error 526 means the server has no valid
certificate yet, and 404 means Traefik has no such domain. **Undo:** delete the
domain in Dokploy and deploy; the site is off again.

**Traefik trusts Cloudflare's forwarded headers.** The app rate-limits by
the first address in `X-Forwarded-For` (`src/lib/request-ip.ts`). By
default Traefik trusts nobody's forwarded headers: it would replace
Cloudflare's "the visitor is X" with Cloudflare's own address, and every
buyer would share one rate-limit bucket (the whole country throttled
together during a sale). Each entrypoint in
`/etc/dokploy/traefik/traefik.yml` now has:

```yaml
forwardedHeaders:
  trustedIPs: [Cloudflare's IPv4 and IPv6 ranges from cloudflare.com/ips, fetched 2026-09-28]
```

A request from those ranges keeps its `X-Forwarded-For`; a request from
anywhere else (someone skipping Cloudflare and hitting the IP directly)
has it replaced, so nobody can fake their address. Added with a script
that refused to touch an unexpected file, after a dated backup
(`traefik.yml.bak-2026-09-28`), then `docker restart dokploy-traefik`
(Traefik reads this file only at start).

- **Undo:** `cp /etc/dokploy/traefik/traefik.yml.bak-2026-09-28 /etc/dokploy/traefik/traefik.yml && docker restart dokploy-traefik`
- **Watch for:** Dokploy rewrites `traefik.yml` for some settings changes
  (e.g. the dashboard's own domain or Let's Encrypt email). After any
  change under Dokploy → Settings → Web Server, run
  `pnpm ansible check production`: it fails if the rule is gone or a range
  is missing. Dokploy may save the list on one line or over many; both are
  fine.
- **Cloudflare's ranges change rarely**, with notice. Compare with
  https://www.cloudflare.com/ips/ once a year (with the API key renewal)
  or when Cloudflare announces a change. The **same list is in the code**
  (`CLOUDFLARE_RANGES` in `src/lib/client-ip.ts`): change both together.

**Proved on 2026-09-28** with a throwaway `traefik/whoami` container on
`ryyvex.org/__whoami`, which echoes the headers a request reaches
the app with (removed right after):

| Request                         | `X-Forwarded-For` at the app                  |
| ------------------------------- | --------------------------------------------- |
| Normal, through Cloudflare      | `<visitor>, <Cloudflare edge>`                |
| Through Cloudflare, with a fake | `1.2.3.4, <visitor>, <Cloudflare edge>`       |
| Skipping Cloudflare, with fakes | `<sender>` only (Traefik replaced the header) |

So Traefik does its part. The app must then read the list **from the
right**, skipping Cloudflare, because the left end is the visitor's own
text: [ADR-037](../decisions/037-visitor-ip-behind-cloudflare.md).
`CF-Connecting-IP` passed a fake straight through when Cloudflare was
skipped, so it is not trusted.

To repeat the test (e.g. after changing Traefik or the ranges):

```sh
docker run -d --rm --name whoami-test --network dokploy-network \
  --label traefik.enable=true \
  --label 'traefik.http.routers.whoami-test.rule=Host(`ryyvex.org`) && PathPrefix(`/__whoami`)' \
  --label traefik.http.routers.whoami-test.entrypoints=websecure \
  --label traefik.http.routers.whoami-test.tls.certresolver=letsencrypt \
  --label traefik.http.routers.whoami-test.priority=1000 \
  --label traefik.http.services.whoami-test.loadbalancer.server.port=80 \
  traefik/whoami:latest
# from a laptop: curl -s https://ryyvex.org/__whoami -H 'X-Forwarded-For: 1.2.3.4' | grep -i forwarded
docker stop whoami-test    # it echoes headers publicly: never leave it running
```

Also in `traefik.yml`: `api: insecure: true` is Traefik's own dashboard
on port 8080 _inside_ the container. That port is not published, so it is
reachable only from Docker's internal network. Leave it.

### 14. Admin accounts and the first real email (2026-09-28)

Admins are created in the worker container (DEPLOY.md § Creating an admin
account). The password is typed at a hidden prompt, so it never lands in
the shell history:

```sh
read -rp 'Email: ' ADMIN_EMAIL
read -rsp 'Password (hidden): ' ADMIN_PW; echo
read -rp 'Name: ' ADMIN_NAME
docker exec ryyvex-app-oypxeh-worker-1 \
  node dist/ops/create-admin.mjs "$ADMIN_EMAIL" "$ADMIN_PW" "$ADMIN_NAME"
unset ADMIN_PW
```

| Admin | Created    | Login                       |
| ----- | ---------- | --------------------------- |
| Raj   | 2026-12-11 | in [SECRETS.md](SECRETS.md) |

The first server's accounts went with its database.

Every admin also signs in with an authenticator-app code (ADR-049). An
admin who lost both their phone and their backup codes is reset from the
worker container: [RUNBOOK.md § An admin lost their phone](../RUNBOOK.md#an-admin-lost-their-phone).

**First production email: a password reset to Evan, 2026-09-28**, on the
first server. (This server's first, also a password reset, arrived on
2026-12-11.) The
first attempt failed: SES refused every send with
`IncompleteSignatureException: Invalid key=value pair (missing
equal-sign) in Authorization header`. Cause: the two SES lines in
Dokploy's Environment still held the template placeholders (`<access key
id>`, `<secret access key>`). Nothing checks their shape, so the worker
started fine and only the first email failed. Fixed by pasting the real
keys from Bitwarden (`AWS worker key (SES)`) and redeploying; the retry
arrived (SES message id `010901a0e671…`), and the reset worked.

**Check the environment's shape without printing any value** (every line
must say `ok`; `EMAIL_FROM` legitimately contains `< >`):

```sh
docker exec ryyvex-app-oypxeh-worker-1 node -e '
for (const n of ["DATABASE_URL","REDIS_URL","BETTER_AUTH_SECRET","R2_ACCESS_KEY_ID","R2_SECRET_ACCESS_KEY","AWS_SES_ACCESS_KEY_ID","AWS_SES_SECRET_ACCESS_KEY"]) {
  const v = process.env[n] ?? "";
  console.log((/<[^>]*>|Bitwarden/.test(v) ? "PLACEHOLDER " : "ok          ") + n + " (length " + v.length + ")");
}'
```

Expected lengths: SES access key id 20 (starts `AKIA`), SES secret 40,
R2 key id 32, R2 secret 64, `BETTER_AUTH_SECRET` 44.

**The first ticket email failed too** (same day): `ENOENT … /app/src/server/pdf/fonts/NotoSans-Regular.ttf`.
The ticket PDF reads its fonts from `<cwd>/src/server/pdf/fonts`; the web
image gets them through Next's file tracing, but the worker image did
not copy them. Fixed in the `Dockerfile`, and **the worker now checks at
boot**: it refuses to start if a font is missing or if an SES key does
not have a key's shape (20 characters `AKIA…`/`ASIA…`, 40 characters),
with a message that names the problem and never the value. The deploy's
smoke test ("the worker stays up") therefore stops either mistake before
production, and a bad edit of the Environment in Dokploy shows at once in
the worker log. After a failed ticket email, the admin re-sends it from
the order page.

**An admin address gets no buyer sign-in link, by design.** The buyer
"email me a sign-in link" form skips any address that belongs to an
admin (the web log says `magic link requested for an admin email — not
sent`), while still answering "check your inbox" so admin addresses
cannot be discovered. Otherwise that inbox alone would open the admin
console, without the password. Test the buyer side with a non-admin
address (in the SES sandbox, one that is verified, or any
`@ryyvex.org` address).

**Reading an email failure:** the worker logs every attempt of a job
(`jobId`, `name`, `attempt`, the provider's error). `auth.account` jobs
retry 3 times; after that the request must be made again.

```sh
docker logs --since 1h ryyvex-app-oypxeh-worker-1 2>&1 | grep -E 'email sent|"level":50'
```

### 15. Test data removed before launch (2026-09-28)

Production had held only test data since the first deploy: the event
`test-delete-me` (draft), one ticket type, one order with its ticket and
12 audit rows, and one promo code. The app cannot delete an event, by
design (ADR-008, and `order_events` is append-only), so the user emptied
the event and order tables by hand. This was a one-off, deliberate
exception to "never run destructive SQL against production", made while
nothing real existed. **Once real orders exist, this must not be
repeated.** It was repeated once more before go-live, under the same
condition: section 22.

1. Backup: `pg_dump -Fc` to `/root/before-wipe-2026-09-28.dump`
   (51,602 bytes, 16 tables of data), copied to the developer's Mac with
   `scp`. Both copies were deleted the same day: they held only discarded
   test data, plus the admin's password hash.
2. One transaction, with no `CASCADE`, so a missed reference would have
   rolled everything back:

   ```sql
   TRUNCATE door_scans, door_passes, tickets, order_events, orders,
            promo_code_ticket_types, promo_codes, ticket_types, events;
   ```

3. Kept: `users`, `accounts` (Evan's admin), `sessions`, `verifications`
   and `settings` (the organizer settings). Counts after: events,
   ticket types, orders, audit rows, tickets and promo codes all 0;
   users 1, accounts 1, settings 1. The site still answers 200.
4. The TEST cover image in R2 `ryyvex-media` became an orphan
   (`events/aaf723b2-c22d-4710-bdcf-c222a4f5ee9e/cover-BlOIeCiND95K.jpg`).
   It was deleted in the Cloudflare dashboard the same day, and
   `media.ryyvex.org` now answers 404 for it.

The demo for Raj runs on the seeded local database (`pnpm db:seed
--reset`, `MAILER=log`), never on production.

### 16. Nightly Postgres backups to R2 (2026-09-28)

Dokploy's built-in database backups (ADR-036), written to the private R2
bucket `ryyvex-backups` ([CLOUDFLARE.md](CLOUDFLARE.md)). Only the
app's Postgres is backed up. Redis holds queues and rate-limit counters,
and an email lost with it can be re-sent from the admin.

| Setting                                  | Value                                                                                                                                                                                           |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Destination (Settings → S3 Destinations) | `r2-backups`: Cloudflare, bucket `ryyvex-backups`, region `auto`, endpoint `https://<account-id>.r2.cloudflarestorage.com` (no bucket in the URL). Key: Bitwarden `Cloudflare R2 backups token` |
| Backup (the Postgres service → Backups)  | database `ryyvex`, prefix `postgres/`, enabled                                                                                                                                                  |
| Schedule                                 | `0 21 * * *`: the server's clock is UTC, so this is **03:00 Dhaka**, when nobody is buying                                                                                                      |
| Retention                                | the latest **14**: two weeks to notice a bad change before its last good copy rotates out                                                                                                       |
| Format                                   | `pg_dump -Fc --no-acl --no-owner … \| gzip` (Dokploy's command), about 10 kB while the database holds no events                                                                                 |
| Object name                              | `postgres/ryyvex-db-iczwiw/<backup name>-<UTC timestamp>.sql.gz`: the prefix, then the App Name (Dokploy before 0.31 had them the other way round)                                              |
| Failure alerts                           | **none yet**; they come in D3, with the uptime alerts. Until then, check that R2 has a file from last night                                                                                     |

**Two more schedules on the same database (2026-10-03, ADR-051):**

| Setting     | Off-site copy                                                                                                                                                                   | Sales-window hourly                                                                          |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Destination | `aws-offsite`: AWS S3, bucket `ryyvex-offsite-backups`, region `ap-south-1`, endpoint `https://s3.ap-south-1.amazonaws.com`. Key: Bitwarden `AWS offsite backups key (Dokploy)` | `r2-backups` (above)                                                                         |
| Prefix      | `postgres/`                                                                                                                                                                     | `postgres-hourly/`, so it never rotates the nightly files                                    |
| Schedule    | `30 21 * * *` = **03:30 Dhaka**, after the R2 one                                                                                                                               | `15 * * * *`, every hour at :15                                                              |
| Keep latest | **empty**: the key can't delete; S3 lifecycle expires files after 35 days ([AWS.md](AWS.md))                                                                                    | 48 (two days)                                                                                |
| Enabled     | on                                                                                                                                                                              | **off**, except from registration opening to the day after the event (RUNBOOK → Event night) |
| First run   | 2026-10-03 manual: 15.6 kB; downloaded and `pg_restore -l` listed 16 tables with data, then deleted                                                                             | not run (a manual run would leave a stray file)                                              |

The backups hold every order and the buyers' names, emails and phone
numbers. The bucket has no public name, and its key can reach this
bucket only.

**Restore test (2026-09-28), off the server:**

1. The first manual backup was downloaded from the R2 dashboard to the
   developer's Mac.
2. It was restored into a throwaway `postgres:17` container, not the dev
   database.
3. The result matched production: 15 tables, 24 migrations with the same
   latest one, the same row counts, and the same md5 over every
   `settings`, `users` and `accounts` row.
4. The container and the downloaded file were deleted afterwards.

Since 2026-10-27 the test is a script: the
[restore drill](../RUNBOOK.md#restore-drill) (ADR-088) restores the newest
S3 copy on this server, in a throwaway container with no network and its
data in memory, and compares it with the live database. Run it monthly,
before each event, and after any change to the backup settings. It
changes nothing on the server: the container and its temp folder are
gone when it ends.

**Restore into an empty database** (rebuilding the server, "Rebuilding
from scratch" step 5). Before the app starts:

1. In the R2 dashboard, download the newest file from `ryyvex-backups`.
2. Copy it to the server with `scp <file> ryyvex:`.
3. On the server:

```sh
C=$(docker ps -q -f name=<postgres App Name> | head -1)
gunzip -c ~/<file>.sql.gz | docker exec -i $C pg_restore -U ryyvex -d ryyvex --no-owner --no-acl --exit-on-error
docker exec $C psql -U ryyvex -d ryyvex -c 'select count(*) from drizzle.__drizzle_migrations'
rm ~/<file>.sql.gz
```

It prints nothing when it works. On a database that already has tables,
it stops at the first one that exists. That is on purpose: this command
never overwrites anything.

Then create the app's role and grants (section 19, steps 3–5, with
the password already in Bitwarden). A backup holds the tables, not the
roles: `--no-acl` leaves out its grants (they name a role a rebuilt
server doesn't have yet, which would stop the restore), and
`app-role.sql` puts them back from the repo.

Restoring over live data is a different case, for example undoing a
bad bulk edit: stop web and worker, restore into a new database, check
it, then switch. The steps are in
[../RUNBOOK.md → Restore from backup](../RUNBOOK.md#restore-from-backup),
rehearsed on 2026-09-29. Dokploy's own
**Restore** button has not been tried, and its documentation does not
say whether it overwrites the target database. Do not use it on
production until it has been tested on a scratch database.

### 17. Disk hygiene (2026-09-28)

The disk is 25 GB, and Dokploy recommends 30. Every deploy pulls new web
and worker images, and the old ones stay behind until something removes
them.

**One-off cleanup:** before it, 14 of 25 GB were used (59%); after, 12 GB
(49%).

- `docker image prune --all --force` freed 977 MB. That is less than the
  sizes listed per image, because old and new images share layers.
  It removes only images that no container uses. GHCR keeps every image,
  so a rollback never needs a local copy.
- `apt-get clean` freed 1.1 GB: 229 `.deb` files from the reinstall
  and the upgrades.

**Kept clean automatically:**

| What      | How                                                                                                                                                                                                                                                                                                                                                                                              | When                                                                             |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| Docker    | Dokploy → Settings → Web Server → **Daily Docker Cleanup** on (`webServerSettings.enableDockerCleanup`). It runs `container prune`, `image prune --all`, `builder prune --all` and `system prune --all`, and waits for a running deploy to finish first. **It never prunes volumes**: Dokploy leaves `volume prune` out on purpose (checked in the v0.30.7 source), so the database data is safe | `50 23 * * *` server time (UTC), which is 05:50 Dhaka and after the 03:00 backup |
| apt cache | `/etc/apt/apt.conf.d/52ryyvex-clean`: `APT::Periodic::CleanInterval "7";`, run by the existing `apt-daily` timer (`apt-get clean`)                                                                                                                                                                                                                                                               | every 7 days                                                                     |
| Logs      | already capped: Docker in section 7, journald by its defaults (~50 MB)                                                                                                                                                                                                                                                                                                                           | always                                                                           |

The daily prune also removes the `migrate` container, which exits after
each deploy. The next deploy creates it again.

**Check:** `df -h /` shows less than 70% used, and
`docker system df` shows a small "Reclaimable" figure for images.

**If the disk gets tight anyway:**

- The worker image is 1 GB, against 323 MB for web. Trimming it is an
  app change (PROGRESS).
- Otherwise, BengalCloud's next plan (section 3's note).

**Never** run `docker volume prune` or `docker system prune --volumes`
here: the Postgres and Redis data live in volumes.

### 18. Monitoring and alerts (2026-09-28)

Something outside the server watches the site, because a check running
on the server can't report that the server itself is down. Everything
else reports into one Telegram group and the developer's email. What to
do when an alert fires is in [../RUNBOOK.md](../RUNBOOK.md). ADR-040
explains the choices.

| Watches                                                                                             | How                                                                                                                                                                                   | Alerts           |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| The site can take an order: `https://ryyvex.org/api/health` (Postgres, Redis, **worker heartbeat**) | Better Stack (free plan), every **3 min**, 1 min confirmation, 3 min recovery, 4 regions                                                                                              | email            |
| The Dokploy dashboard: `https://deploy.ryyvex.org/`                                                 | Better Stack, same settings                                                                                                                                                           | email            |
| Deploy done, build failed, **database backup** (success and failure), Dokploy restarted             | Dokploy → Settings → Notifications: `telegram-alerts` and `email-alerts` (Gmail SMTP, `smtp.gmail.com:587`, app password). Docker cleanup, volume backup and server threshold are off | Telegram + email |
| Disk `/` above **80 %**                                                                             | `disk-alert.timer` (hourly, up to 5 min random delay) runs `/usr/local/sbin/disk-alert`. It messages at most once a day while the disk stays high, and once when it recovers          | Telegram         |

- **Telegram:** a bot in a private group `ryyvex alerts`, with the
  developer only for now. Add Raj to the group if he wants the alerts.
  The bot token and chat ID are in Bitwarden `Alerts: Telegram bot`. On the
  server they are in `/etc/ryyvex/alerts.env` (root, mode 600).
- **Why Gmail's SMTP for Dokploy's email, not SES:** the alerts keep
  arriving when SES is the thing that is broken.
- **Better Stack's free plan** has email only (no push, no Telegram),
  3-minute checks and no SSL or domain expiry checks. Worst case, you hear
  about an outage about 4 minutes in. A Gmail filter on
  `from:(betterstack.com)` (never spam, always important) makes the email
  show up as a phone notification.
- **Disk alert files** are Ansible's since 2026-10-06 (role `disk_alert`,
  `ops/ansible/roles/disk_alert/files/`: the script plus its `.service`
  and `.timer`; [ANSIBLE.md](ANSIBLE.md)). First installed by hand with
  `scp` + `install` + `systemctl enable --now disk-alert.timer`. To change
  them: edit the role, `pnpm ansible check production`, then `apply`.
  `alerts.env` is written from `.env` (`ALERTS_TELEGRAM_BOT_TOKEN`,
  `ALERTS_TELEGRAM_CHAT_ID`), never shown in Ansible's output. The script takes `DISK_ALERT_THRESHOLD`
  for a test, so `DISK_ALERT_THRESHOLD=1 /usr/local/sbin/disk-alert` sends
  a message now.

**Check:**

- `systemctl list-timers disk-alert.timer` shows the next run.
- `pnpm ansible check production` reports `changed=0` (the files match
  the role).
- The Better Stack monitors show Up.
- Dokploy → Notifications → **Test** posts to the group.

**Not watched yet:**

- CPU and memory. Dokploy's thresholds need its monitoring agent, which
  costs RAM on a 4 GB box.
- Certificate and domain expiry (a paid Better Stack feature). The
  runbook has the dates to watch.

### 19. The app's own database role (2026-09-29, ADR-044)

Until this step, the web app and the worker connected as `ryyvex`,
a superuser: a SQL injection or a bug would have had every right in the
cluster. Now:

| Role         | Used by                                             | Can                                                                                                                                                         |
| ------------ | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ryyvex`     | `migrate` (`MIGRATE_DATABASE_URL`), Dokploy backups | everything (owner, superuser)                                                                                                                               |
| `ryyvex_app` | web and worker (`DATABASE_URL`)                     | read, insert, update, delete rows in `public`; **not** update or delete `order_events`, `door_scans` and `door_decisions`; no schema changes, no `TRUNCATE` |

The grants are in the repo: [`ops/db/app-role.sql`](../../ops/db/app-role.sql).
It holds no password and is safe to re-run. CI checks it on every push
(`tests/integration/db-role.test.ts`).

**Re-run it after any deploy that adds a table** (step 3 below, after the
merge AND the deploy, since it reads `main`): migrations run as the owner,
so a new append-only table can still be rewritten by the app until the
script's REVOKE covers it. Check with
`select has_table_privilege('ryyvex_app','<table>','UPDATE')` → `f`.

**Steps, in this order** (so no deploy ever runs without the variable it
needs):

1. **Before merging the PR:** Dokploy → the compose app → Environment:
   add `MIGRATE_DATABASE_URL` with the **same value** as the current
   `DATABASE_URL`. Save. Nothing restarts.
2. Merge. The Deploy workflow deploys as usual; `migrate` now reads
   `MIGRATE_DATABASE_URL`.
3. On the server, create the role and its grants, straight from `main`:
   ```sh
   C=$(docker ps -q -f name=ryyvex-db-iczwiw | head -1)
   curl -fsSL https://raw.githubusercontent.com/Ashfak-Hossain/ryyvex/main/ops/db/app-role.sql \
     | docker exec -i $C psql -v ON_ERROR_STOP=1 -U ryyvex -d ryyvex
   ```
   On an empty database it stops at its last line, because the tables
   don't exist yet. Run it again after the first deploy: until then the
   app could rewrite the audit tables.
4. Give it a password. Generate 32 letters and digits (no symbols) in
   Bitwarden, item `Database: Postgres app role`, then type it at the
   prompt (twice). `\password` keeps it out of shell history and logs:
   ```sh
   docker exec -it $C psql -U ryyvex -d ryyvex -c '\password ryyvex_app'
   ```
5. Check the login (prompts for the password). Use the App Name, never
   `-h localhost`: the Postgres image lets anyone in from there without a
   password, so that would prove nothing.
   ```sh
   docker exec -it $C psql -h ryyvex-db-iczwiw -U ryyvex_app -d ryyvex \
     -c 'select current_user, (select count(*) from orders) as orders'
   ```
6. Save the URL in the Bitwarden item:
   `postgresql://ryyvex_app:<password>@ryyvex-db-iczwiw:5432/ryyvex`.
   Dokploy → Environment: set `DATABASE_URL` to it. Save, then **Deploy**.

**Check:**

- `/api/health` says `ok`, and an admin can sign in.
- Web and worker connect as the app role (nothing but `migrate`, backups
  and your own psql should show `ryyvex`):
  ```sh
  docker exec $C psql -U ryyvex -d ryyvex -c \
    "select usename, count(*) from pg_stat_activity where datname = 'ryyvex' group by 1"
  ```
- The audit trail is protected (must say `permission denied`):
  ```sh
  docker exec -it $C psql -h ryyvex-db-iczwiw -U ryyvex_app -d ryyvex \
    -c 'delete from order_events where false'
  ```

### 20. Only Cloudflare reaches the web ports (2026-09-30, ADR-045)

**Why:** the server's address is public (the DNS-only `deploy` record
gave it away, and DNS history and certificate logs keep it). Anyone could send HTTPS straight to it and reach the site
without Cloudflare in front: no DDoS protection, no WAF, no rate limits
added there. Rate-limit keys were already safe (ADR-037); this closes
the rest.

**How the traffic flows, and where each part is closed:**

| Path                              | How it reaches Traefik                                        | Closed by                                                                                                                                         |
| --------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| IPv4 80/443 (Cloudflare's way in) | Docker NAT on `eth0`, then the `FORWARD` chain (not ufw)      | `origin-lockdown` (Ansible role `origin_lockdown`): `DOCKER-USER` jumps to `ORIGIN-LOCKDOWN`, which allows Cloudflare's ranges and drops the rest |
| IPv6 80/443                       | `docker-proxy` listening on `[::]`, through ufw (`INPUT`)     | ufw: the 80/443 rules deleted. Cloudflare reaches the server over IPv4 only (no AAAA)                                                             |
| UDP 443 (HTTP/3)                  | Docker NAT                                                    | the same `ORIGIN-LOCKDOWN` chain                                                                                                                  |
| TCP 3000 (Dokploy dashboard)      | Docker NAT, only while published (a new server; an emergency) | the same script: dropped for everyone, Cloudflare included (since 2026-10-06)                                                                     |
| SSH 22                            | ufw                                                           | unchanged (keys only, section 2)                                                                                                                  |

The script also sets the same rules for IPv6 in `DOCKER-USER`, in case
Docker ever starts NAT-ing IPv6. `--ctdir ORIGINAL` keeps the replies to
the containers' own outgoing connections (SES, R2, Telegram) out of it.
The Cloudflare ranges in the script must equal `src/lib/client-ip.ts`
(a unit test checks) and Traefik's trusted IPs (section 13).

**Steps** (in this order: the dashboard must be behind Cloudflare before
the server stops answering anyone else):

1. **Cloudflare → Security → WAF → Custom rules → Create rule.**
   - Name: `deploy API - no challenges`
   - Expression (Edit expression):
     `(http.host eq "deploy.ryyvex.org" and starts_with(http.request.uri.path, "/api/"))`
   - Action: **Skip** → "All remaining custom rules", and under "More
     components to skip": **Browser Integrity Check**, **Security
     Level**, **User Agent Blocking**.
   - Deploy. Dokploy's API key still guards every call; this only stops
     Cloudflare from challenging GitHub's.
2. **Cloudflare → DNS:** `deploy` → **Proxied** (orange cloud). Check:
   the dashboard opens and signs in; `curl -s -o /dev/null -w '%{http_code}\n' https://deploy.ryyvex.org/api/compose.one`
   prints `401` (Dokploy's answer), not `403` (a Cloudflare challenge).
3. **Install the lockdown.** Today: Ansible role `origin_lockdown`
   (`pnpm ansible apply production --tags origin_lockdown`; the files are in
   `ops/ansible/roles/origin_lockdown/files/`). How it was first done, by
   hand, from the laptop:
   ```sh
   scp ops/server/origin-lockdown ops/server/origin-lockdown.service ryyvex:/tmp/
   ```
   then on the server:
   ```sh
   install -m 755 /tmp/origin-lockdown /usr/local/sbin/origin-lockdown
   install -m 644 /tmp/origin-lockdown.service /etc/systemd/system/origin-lockdown.service
   systemctl daemon-reload
   systemctl enable --now origin-lockdown.service
   origin-lockdown status
   ```
   **If the site stops answering:** `origin-lockdown remove` opens 80/443
   to everyone again at once; then find out why.
4. **Close IPv6 80/443 in ufw:**
   ```sh
   ufw delete allow 80/tcp
   ufw delete allow 443/tcp
   ufw status
   ```
   Only OpenSSH (IPv4 and IPv6) is left. IPv4 web traffic never passed
   through these rules.

**Check:**

- `pnpm infra:check` (laptop): `deploy → proxied through Cloudflare` and
  `origin refuses direct 80/443` are ✓.
- `https://ryyvex.org/api/health` and the dashboard work as before;
  Better Stack stays green; the next deploy from GitHub succeeds.
- `systemctl is-enabled origin-lockdown.service` → `enabled`, and after
  a reboot `origin-lockdown status` shows the rules again.

**Emergency way in** is unchanged (section 9): the SSH tunnel arrives from
inside the server (loopback, not `eth0`), so the lockdown never blocks
it, 3000 included.

**Cloudflare changes its ranges** (rarely; cloudflare.com/ips): update
the script, `src/lib/client-ip.ts` and Traefik's `trustedIPs` together,
then reinstall the script (step 3) and `systemctl restart
origin-lockdown.service`.

### 21. A cap on requests in flight (2026-09-30, ADR-047)

**Why:** the load test ([LOAD-TEST.md](../LOAD-TEST.md)) showed how the web
fails under a flood: requests queue inside Node until its heap (half the
container's 1 GB) fills, and the process crashes and restarts. Traefik's
`inFlightReq` middleware answers **429 at once** when the site already has
its cap of requests in progress, so the web never holds more than it can
work through. Over the cap a visitor gets Traefik's plain "Too Many
Requests" and tries again (a friendlier page would need a server that
isn't the overloaded web; not worth it at this size).

**The cap is 100**, per host (Traefik's default groups by the `Host`
header, so `ryyvex.org` shares one budget; the dashboard has its
own). Chosen on the load stack (LOAD-TEST.md → Load shedding): with 100
in flight the web stayed near 250 MB even at 220 views/s, far from the
heap limit, so it cannot crash; and 200 buyers pressing "Register" at
the same moment all got an answer (100 held, 100 refused who would have
found it sold out). A cap of 40 served a sustained flood faster, but
turned away 160 of those 200 buyers at once: the on-sale moment matters
more.

**Steps:**

1. **The middleware**, as a new file in Traefik's dynamic directory
   (Traefik picks it up by itself; nothing uses it yet):
   ```sh
   cat > /etc/dokploy/traefik/dynamic/inflight.yml <<'EOF'
   # SERVER.md section 21 / ADR-047: at most 100 requests in progress per
   # host; over that, 429 at once instead of queueing inside Node.
   http:
     middlewares:
       inflight-cap:
         inFlightReq:
           amount: 100
   EOF
   ```
2. **Put it on the `websecure` entrypoint**, so every router on 443 gets
   it, including the app's (Dokploy generates those from labels, so a
   per-router middleware would not survive a redeploy). Back up first,
   then add two lines under `websecure`'s `http:`:
   ```sh
   cd /etc/dokploy/traefik
   cp traefik.yml traefik.yml.bak-2026-09-30
   grep -c '^    http:$' traefik.yml        # must print 1 (websecure's)
   sed -i 's/^    http:$/    http:\n      middlewares:\n        - inflight-cap@file/' traefik.yml
   diff traefik.yml.bak-2026-09-30 traefik.yml
   ```
   The diff must show exactly the two added lines, before `tls:`.
3. **Restart Traefik** (it reads `traefik.yml` only at start; the site is
   away for a few seconds): `docker restart dokploy-traefik`, then
   `docker logs dokploy-traefik --since 2m 2>&1 | grep -i error` prints
   nothing new.

**Check:**

- The site and the dashboard load; `https://ryyvex.org/api/health`
  is ok.
- Traefik reports the middleware on the app's router:
  `docker exec dokploy-traefik wget -qO- http://localhost:8080/api/http/routers | grep -o '"middlewares":\[[^]]*\]' | sort | uniq -c`
  shows `inflight-cap@file` on the `websecure` routers.

- **Undo:** `cp /etc/dokploy/traefik/traefik.yml.bak-2026-09-30 /etc/dokploy/traefik/traefik.yml && docker restart dokploy-traefik`
  (the dynamic file can stay; unused it does nothing).
- **Watch for:** the same Dokploy rewrite as section 13. After any change
  under Dokploy → Settings → Web Server:
  `grep -c inflight-cap /etc/dokploy/traefik/traefik.yml` must print `1`.
- **Change the cap** by editing `inflight.yml`: Traefik reloads it without
  a restart. Re-measure on the load stack first (LOAD-TEST.md).

### 22. Test data removed before go-live (2026-10-14)

The same one-off exception as section 15, made for the same reason: nothing
real existed yet. Raj confirmed it first. Production held only the launch
rehearsal (Phase 7.7) and later tests: the events `test-night` (archived)
and `nothing` (published), 2 ticket types, 7 orders with 59 audit rows and
24 tickets, 3 gate passes with 87 scans, and 2 test buyer accounts. No promo
codes or sponsors. **Once real orders exist, this must not be repeated.**

1. Backup: `pg_dump -Fc` to `/root/before-golive-wipe-2026-10-14.dump`
   (73,752 bytes; `pg_restore -l` lists 18 tables of data), then
   `chmod 600`. It held the test data and the admin's password hash, so
   it was deleted the same day, once the wipe was checked.
2. One transaction as the owner role, with no `CASCADE`, so a missed
   reference would have rolled everything back:

   ```sql
   BEGIN;
   TRUNCATE door_decisions, door_scans, door_passes, tickets, order_events,
            orders, promo_code_ticket_types, promo_codes, ticket_types,
            events, sponsors;
   DELETE FROM users WHERE role = 'buyer';   -- sessions, accounts, 2FA cascade
   DELETE FROM verifications;                 -- stale sign-in links
   COMMIT;
   ```

   Output: `TRUNCATE TABLE`, `DELETE 2`, `DELETE 3`, `COMMIT`.

3. Kept: the admin (`users`, `accounts`, `two_factors`, `sessions`), the
   `settings` row and the 27 migrations. Counts after: every event, order,
   ticket and gate table 0; users 1. `/api/health` ok; the home page lists
   no events and `/events/nothing` answers 404.
4. Redis: the finished jobs that still carried the test orders' email
   addresses were removed with BullMQ's `clean()` from inside the worker
   container (`orders`: 3 failed, 10 completed; `holds`: 100 completed).
   The `expire-holds` and `worker.ping` schedulers were left alone.
5. R2 `ryyvex-media`: both covers under `events/` deleted in the
   dashboard; their URLs answer 404. Sentry: the synthetic issues
   PRODUCTION-1 to 3 resolved.
6. Admin → Settings filled with the organizer's real bKash and contact
   details (they replace the placeholders the payment page showed).

The nightly backups in R2 and S3 still hold the test data until they
rotate out. v1.0.0 was tagged the same night on the deployed commit
`23d2f08`.

---

## Verify

The whole server in one read-only run (from a laptop):

```sh
ssh ryyvex '
  . /etc/os-release; echo "OS: $PRETTY_NAME, kernel $(uname -r)"
  echo "host: $(hostname)"
  sshd -T | grep -Ei "^(passwordauthentication|kbdinteractiveauthentication|permitrootlogin)"
  swapon --show --noheadings; sysctl vm.swappiness
  apt-config dump | grep -E "Periodic::(Update-Package-Lists|Unattended-Upgrade) "
  timedatectl | grep -E "synchronized|NTP"
  ufw status | head -1
  docker version --format "Docker {{.Server.Version}}"
  docker service ls --format "{{.Name}} {{.Replicas}} {{.Image}}"
  docker ps --format "{{.Names}}: {{.Status}}"
  df -h / | tail -1
  [ -f /var/run/reboot-required ] && echo "REBOOT PENDING" || echo "no reboot pending"
'
# From outside: only 22 may answer. 80 and 443 answer Cloudflare only
# (section 20), so from a laptop they time out and read as closed.
for p in 22 80 443 2377 3000 5432 6379 7946; do
  nc -z -G 3 163.128.216.30 $p 2>/dev/null && echo "$p open" || echo "$p closed"
done
# The dashboard: 302 is right (Cloudflare Access's sign-in, section 20).
curl -sS -o /dev/null -w 'dashboard: %{http_code}\n' https://deploy.ryyvex.org/
```

`nc -G` is the macOS spelling; on Linux use `nc -z -w 3`.

## Rebuilding from scratch

If the server is lost or has to be replaced (a new plan, a new provider),
nothing on it is unique: the app comes from GHCR images, the data from
the Postgres backup, the settings from Bitwarden. Rehearsed on the lab VM
on 2026-10-06 ([ANSIBLE.md](ANSIBLE.md)).

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 240}}}%%
flowchart TB
    subgraph play ["1 · The playbook: pnpm ansible apply production · about 7 minutes"]
        direction LR
        machine["`**The machine**
        SSH · swap · firewall
        Docker's log limits`"] --> lock["`**Origin lockdown**
        armed before Docker starts`"] --> docker["`**Docker 28.5.0**
        from its signed apt repo`"] --> dokploy["`**Dokploy installed**
        Swarm · Traefik`"] --> rest["`**The rest**
        sysctl · apt · disk alert`"] --> guard["`**Traefik check**
        stops here, as expected`"]
    end

    subgraph once ["2 · By hand, once"]
        direction LR
        owner["`**Owner account**
        through the SSH tunnel`"] --> edits["`**Traefik's two edits**
        trusted IPs · in-flight cap`"] --> rerun["`**Playbook again**
        then check: changed=0`"]
    end

    subgraph app ["3 · The app comes back"]
        direction LR
        dns["`**DNS to the new IP**
        Terraform`"] --> domain["`**Dashboard address**
        set in Dokploy`"] --> data["`**Postgres and Redis**
        restore the latest backup
        the app's database role`"] --> compose["`**The compose app**
        its environment
        from Bitwarden`"] --> deploy["`**Deploy**
        GitHub Actions`"]
    end

    play --> once --> app

    classDef manual stroke-dasharray: 6 4
    class owner,edits,domain,data,compose manual
```

Dashed: by hand. In order:

1. A new VPS with Ubuntu 24.04 and your SSH public key (from the
   provider's panel). Put the root password in Bitwarden (`Server: root password`).
   Point the `ryyvex` alias in `~/.ssh/config` at the new IP.
2. **The playbook** ([ANSIBLE.md](ANSIBLE.md)), with the Telegram alert
   values in `.env` (the disk alert needs them):

   ```sh
   pnpm ansible apply production
   ```

   It does sections 2 to 8 and the parts of 10, 17, 18, 20
   and 21 that live in files, in the right order (firewall, `daemon.json`
   and the origin lockdown **before** Docker, Docker before Dokploy). About 7 minutes. It is
   **expected to stop at the last role, `traefik`**: a fresh Dokploy's
   `traefik.yml` doesn't have the two hand edits yet (step 4). If it stops
   at `swap` instead, remove the image's own swap file (section 3) and run
   it again. Then check that SSH refuses a password (section 2).

3. Create the Dokploy owner account **at once**, through the tunnel (the
   run prints the command; section 8). Port 3000 is already closed to
   the internet.
4. Traefik's two hand edits in `/etc/dokploy/traefik/traefik.yml`:
   section 13's `trustedIPs` on `web` and `websecure`, and section 21's
   `inflight-cap@file` middleware on `websecure`. Then restart Traefik
   (`docker restart dokploy-traefik`) and run the playbook again: it must
   finish with `failed=0`, and `pnpm ansible check production` with
   **`changed=0`**.
5. Section 9: point the site and `deploy` at the new IP (Terraform,
   `ryyvex_server_ip` in `ops/terraform/cloudflare/ryyvex.tf`; and the IP in this
   file, CLOUDFLARE.md, `scripts/infra-check.ts` and
   `.claude/hooks/guard-bash.sh`), set the Server Domain, remove the 3000
   publish. Then let the new IP send email, or **no ticket email goes
   out**: Cloudflare → Manage Account → Account API Tokens →
   `ryyvex-worker-email` → Client IP filtering → the new IPv4.
6. Section 10: the project, Postgres and Redis. **Restore the latest
   Postgres backup** into the new database before the app starts
   (section 16, "Restore into an empty database"), then create the app's
   role (section 19, steps 3–5, with the password already in Bitwarden
   `Database: Postgres app role`), then set up section 16's
   destination and nightly backup again. The new
   App Names get new suffixes: update this file, RUNBOOK.md, SECRETS.md,
   `scripts/restore-drill.ts` and its test, the `/prod-check` and
   `/event-ready` commands, and the URLs in Bitwarden.
7. Section 11: the Compose app and its Environment, from Bitwarden. Put
   its new compose ID in GitHub's `DOKPLOY_COMPOSE_ID` secret. Then set the
   site's domain in Dokploy (section 13).
8. Deploy: GitHub → Actions → Deploy → Run workflow (branch `main`).
   Check as in section 12. If you started with no backup to restore, now
   run `app-role.sql` again (section 19, step 3), create the admin
   accounts (section 14) and fill in Admin → Settings. Then have the site
   send you a sign-in link, to see that email works.
9. The gate relay, the docs site and Web Analytics don't run on this server,
   so there is nothing to rebuild: the app finds them through its
   Environment (section 11).

## History

| Date       | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-09-26 | VPS bought (Ubuntu 22.04 image)                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-09-27 | Reinstalled with Ubuntu 24.04; updates; SSH keys only; 2 GB swap; automatic security updates on; hostname `echoandaura`                                                                                                                                                                                                                                                                                                                                                |
| 2026-09-27 | ufw installed and enabled (22, 80, 443, 3000); Docker log limits in `/etc/docker/daemon.json`, before Docker                                                                                                                                                                                                                                                                                                                                                           |
| 2026-09-27 | Dokploy v0.30.7 installed (Docker 28.5.0, Traefik v3.6, Swarm). Owner account created via SSH tunnel; nobody had claimed it in the ~2 h port 3000 was open                                                                                                                                                                                                                                                                                                             |
| 2026-09-27 | Dashboard at https://deploy.echoandaura.com (DNS only, Let's Encrypt). Port 3000 closed; outside scan: only 22, 80, 443 answer                                                                                                                                                                                                                                                                                                                                         |
| 2026-09-27 | Audit of the provider's image: recipes only start qemu-guest-agent; stale recipe logs from other machines removed; one SSH key, root the only shell                                                                                                                                                                                                                                                                                                                    |
| 2026-09-27 | App Postgres 17 (1 GiB) and Redis 7 (256 MiB) in Dokploy project `echoandaura`; no external ports; reachable on `dokploy-network`, closed from outside                                                                                                                                                                                                                                                                                                                 |
| 2026-09-27 | Compose app `echoandaura-app` (Git source, `main`, Autodeploy off) with its Environment; not deployed yet. Dokploy 2FA on                                                                                                                                                                                                                                                                                                                                              |
| 2026-09-27 | `vm.overcommit_memory = 1` for Redis snapshots (`/etc/sysctl.d/99-redis.conf`)                                                                                                                                                                                                                                                                                                                                                                                         |
| 2026-09-27 | **First deploy**: PR #1 (`bf87d7e`) → CI → Deploy → Dokploy in ~10½ min; 15 tables; web healthy, worker running. Not public yet                                                                                                                                                                                                                                                                                                                                        |
| 2026-09-28 | Cloudflare checked (Full strict, Always Use HTTPS off); Traefik entrypoints trust Cloudflare's ranges for `X-Forwarded-For`                                                                                                                                                                                                                                                                                                                                            |
| 2026-09-28 | **Site public**: `echoandaura.com` + `www` (proxied, www → root 301), web domain in Dokploy (Let's Encrypt). whoami test: Traefik trust works; app must read XFF from the right (ADR-037)                                                                                                                                                                                                                                                                              |
| 2026-09-28 | PR #3 deployed (admin self-service, limiter fix). Evan's admin created. SES keys were template placeholders in Dokploy → fixed; first production email sent and received                                                                                                                                                                                                                                                                                               |
| 2026-09-28 | Ticket email failed (worker image lacked the PDF fonts). Fix: fonts copied; worker refuses to boot without fonts or with malformed SES keys                                                                                                                                                                                                                                                                                                                            |
| 2026-09-28 | Test data removed (§ 15): backup first, then event/order tables emptied in one transaction; admin account and settings kept; backups and the orphaned R2 cover deleted                                                                                                                                                                                                                                                                                                 |
| 2026-09-28 | Nightly Postgres backups (§ 16): R2 destination `r2-backups`, `0 21 * * *` UTC (03:00 Dhaka), keep 14. First backup restored on the Mac and matched production exactly                                                                                                                                                                                                                                                                                                 |
| 2026-09-28 | Disk 59 % → 49 % (old images, apt cache). Dokploy Daily Docker Cleanup on (never volumes); apt `CleanInterval 7` (§ 17)                                                                                                                                                                                                                                                                                                                                                |
| 2026-09-28 | Monitoring (§ 18): Better Stack on `/api/health` and the dashboard; Dokploy notifications to Telegram + Gmail; hourly disk alert (`ops/server/`)                                                                                                                                                                                                                                                                                                                       |
| 2026-09-29 | App's own DB role (§ 19): `echoandaura_app` created from `ops/db/app-role.sql`, password via `\password` (Bitwarden `Postgres app role (prod)`); `MIGRATE_DATABASE_URL` = owner; `DATABASE_URL` switched and redeployed. Checked: 12 connections as the app role, `delete from order_events` refused, health ok                                                                                                                                                        |
| 2026-09-29 | Restore over live data rehearsed (RUNBOOK): live dumped (read-only), the 2026-09-28 21:00 UTC backup restored into scratch `echoandaura_rehearsal` with `--no-acl` + `app-role.sql`, app role read it and was refused on `order_events`, rename swap done between scratch databases. ~5 min, mostly the R2 download. Scratch databases dropped, dump and backup copy deleted; live `echoandaura` untouched                                                             |
| 2026-09-30 | Origin lockdown (§ 20): WAF skip rule for `deploy` `/api/*`, `deploy` proxied; `origin-lockdown` + `.service` installed and enabled (15 IPv4 / 7 IPv6 Cloudflare ranges in `DOCKER-USER`); ufw 80/443 deleted (only OpenSSH left). Checked: direct 80/443 time out, site/dashboard/API through Cloudflare fine, worker reaches SES; **rebooted**: rules back on their own, all containers up in <1 min, `infra:check` green                                            |
| 2026-09-30 | In-flight cap (§ 21): `dynamic/inflight.yml` (`inflight-cap`, `inFlightReq` 100); `traefik.yml` backed up (`.bak-2026-09-30`) and the middleware added to `websecure`; Traefik restarted; both HTTPS routers carry it, site and health ok (ADR-047). A `python:3-alpine` image pulled by mistake during a check was removed                                                                                                                                            |
| 2026-10-03 | Backups (§ 16, ADR-051): Dokploy S3 destination `aws-offsite` (AWS S3 `echoandaura-offsite-backups`, delete-denied key); schedule `30 21 * * *` prefix `postgres/`, keep-latest empty, enabled; manual run verified (first try reported failure: the key lacked read for rclone's check, fixed in the stack). R2 schedule `15 * * * *` prefix `postgres-hourly/`, keep 48, **disabled**                                                                                |
| 2026-10-04 | App role (§ 19): `app-role.sql` re-run after the deploy of migration 0025 (ADR-053) — `door_decisions` append-only; checked `has_table_privilege` UPDATE/DELETE → `f`/`f`. (A first run before the merge changed nothing: it read `main`'s older script.)                                                                                                                                                                                                              |
| 2026-10-05 | Email (ADR-057): Dokploy → compose app → Environment: `MAILER=cloudflare`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_EMAIL_API_TOKEN` (account token `echoandaura-worker-email`: Email Sending Edit only, IP-restricted to the VPS, no expiry; in Bitwarden) → redeployed; worker healthy. SES values left in place as the rollback (`MAILER=ses`)                                                                                                                          |
| 2026-10-05 | Gate relay (ADR-058): Dokploy Environment `RELAY_URL=https://relay.echoandaura.com`, `RELAY_SECRET` (Bitwarden "Gate relay secret") → deployed; worker runs queues orders, holds, relay; door CSP allows the relay                                                                                                                                                                                                                                                     |
| 2026-10-06 | Ansible (9.2 slice C): origin lockdown, disk alert and Traefik's in-flight file managed by roles; the scripts moved from `ops/server/` to `ops/ansible/roles/`. `traefik.yml` stays Dokploy's: Ansible only checks the § 13 trustedIPs and § 21 middleware are still there. Production check: changed=0                                                                                                                                                                |
| 2026-10-06 | Ansible (9.2 slice D, PR #63): `pnpm ansible apply production` changed=4, all origin lockdown: port 3000 dropped from `eth0` for everyone (IPv4 + IPv6), interface now read from `/etc/default/origin-lockdown`, service re-applied ("applied on eth0"). Checked: only 22 answers from outside; `/api/health` 200; dashboard 302 to Cloudflare Access; `pnpm ansible check production` changed=0. Dokploy itself unchanged (role `dokploy` found it, installs nothing) |
| 2026-10-14 | **Test data removed before go-live** (§ 22): dump in `/root`, deleted the same day, one-transaction wipe of the event, order, ticket and gate tables plus the 2 test buyers; Redis finished jobs cleaned; R2 covers deleted; Settings filled. **v1.0.0** released on the deployed `23d2f08` (images tagged `v1.0.0`)                                                                                                                                                   |
| 2026-10-15 | Web Analytics (ADR-077): Dokploy → compose app → Environment: `CF_WEB_ANALYTICS_TOKEN` (the public site token, `pnpm tf:cloudflare output -raw web_analytics_token`; not in Bitwarden) → redeployed `845fc66`. Checked live: beacon with a matching nonce on `/`, `/events`, `/terms`, none on `/orders/find` or a ticket page; `connect-src` gains `cloudflareinsights.com` only where the beacon runs                                                                |
| 2026-10-26 | Nothing changed on the server. A rebuild now gets Docker from Docker's signed apt repository through Ansible (§ 8, ADR-085), the same repository line, key and version production already has. Production check: **ok=50 changed=0**                                                                                                                                                                                                                                   |
| 2026-12-10 | **New server** (R4): the first one died after its last backup on 2026-11-26, and it held no data to bring back. A new BengalCloud VPS (same plan, `163.128.216.30`), Ubuntu 24.04, audited and updated, then the playbook: second run **ok=48 changed=0**. Traefik's two hand edits put in, Dokploy owner account created. Found: a first run left password login on until `ssh` was restarted by hand                                                                 |
| 2026-12-10 | New server, R4 step 8 (§ 9): dashboard at https://deploy.ryyvex.org behind Cloudflare Access. Let's Encrypt certificate until 2027-03-10. Dokploy's save reformatted `traefik.yml`: backup (`.bak-2026-12-10-before-domain`) put back with the new email, Traefik restarted. Port 3000 unpublished. Checked: only 22 answers from outside; production check **ok=49 changed=0** (`--skip-tags alerts_secret`)                                                          |
| 2026-12-10 | Dokploy two-factor sign-in on for the owner account (R4). Dokploy is at v0.31.9                                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-12-10 | Swap corrected to 2 GB (§ 3): the image's own 128 MB `/swapfile` had stayed, because the playbook only creates one where none exists. Deleted by hand, then the playbook's `swap` role: **changed=4 failed=0**                                                                                                                                                                                                                                                         |
| 2026-12-10 | The app's Postgres 17 (1 GiB, `ryyvex-db-iczwiw`) and Redis 7 (256 MiB, `ryyvex-redis-xgqgmq`) in Dokploy project `ryyvex` (§ 10), both empty, with new passwords; no external ports, on `dokploy-network`                                                                                                                                                                                                                                                             |
| 2026-12-10 | The app's database role `ryyvex_app` created on the empty database, with a new password (§ 19). Its login works. `app-role.sql` stops at its last line until the tables exist: **run it again after the first deploy**, or the app can rewrite `order_events`                                                                                                                                                                                                          |
| 2026-12-10 | Nightly backups to R2 set up (§ 16): destination `r2-backups`, bucket `ryyvex-backups`, 03:00 Dhaka, keep 14. First manual run worked (409 B: no tables yet). Dokploy 0.31 names files differently: `postgres/ryyvex-db-iczwiw/<backup name>-<UTC timestamp>.sql.gz`, prefix first                                                                                                                                                                                     |
| 2026-12-10 | Off-site backups to AWS set up (§ 16): destination `aws-offsite`, schedule `offsite` at 03:30 Dhaka, keep-latest empty. First manual run checked: the file is in S3 and `pg_restore -l` reads it (409 B: no tables yet). Schedule `hourly` (R2, keep 48) created, **off** until an event's sales window                                                                                                                                                                |
| 2026-12-11 | Compose app `ryyvex-app` (App Name `ryyvex-app-oypxeh`) created in Dokploy project `ryyvex` (§ 11), its Environment filled in, and GitHub given a new deploy key for it. Reported by the owner. Nothing deployed yet                                                                                                                                                                                                                                                   |
| 2026-12-11 | First deploy on the new server (§ 12): the Deploy workflow, run by hand on `main`, deployed `bbd9d98`. Checked: `migrate` Exited (0), 17 tables, web healthy, worker up, `/api/health` all true, `/api/deployment` says the same commit. The run ends red at its last step until `ryyvex.org` has DNS (R5). Autodeploy is off                                                                                                                                          |
| 2026-12-11 | `app-role.sql` run again after the first deploy (§ 19). Checked with `\dp`: `ryyvex_app` can only read and insert in `order_events`, `door_scans` and `door_decisions`                                                                                                                                                                                                                                                                                                 |
| 2026-12-11 | Dokploy updated to v0.31.11, and Traefik by hand from v3.6.25, no longer maintained, to **v3.8.0** (§ 8). `traefik.yml` and the certificates unchanged, the in-flight cap still on `websecure`, no errors in the log                                                                                                                                                                                                                                                   |
| 2026-12-11 | Reboot fix (§ 8, ADR-094) applied with Ansible: `dokploy-traefik.service` installed, `/etc/dokploy` 755. Production check afterwards: **changed=0**. **Rebooted twice**: everything up within a minute, `/api/health` all true, 80, 443 and 3000 closed from outside, the dashboard still behind Cloudflare Access. The service had nothing to start: the fault itself was seen only in the lab                                                                        |
| 2026-12-11 | After the reboots, the old Traefik container and the copy of its settings deleted (§ 8)                                                                                                                                                                                                                                                                                                                                                                                |
| 2026-12-11 | **ryyvex.org is live** (§ 13). In Dokploy: the domain `ryyvex.org` on `web`, and `RELAY_URL`, `RELAY_SECRET` and `CF_WEB_ANALYTICS_TOKEN` in the Environment. Let's Encrypt certificate until 2027-03-11. Deploy run 48827288048 at `6563eee` is this server's first green one. Checked: `/api/health` all true                                                                                                                                                        |
| 2026-12-11 | Admin account for Raj, with two-factor sign-in (§ 14), and Admin → Settings saved, both reported by the owner. First real email from this server: a password reset, which arrived; the worker log says `account email sent`                                                                                                                                                                                                                                            |
| 2026-12-12 | Header test repeated (§ 13) with a throwaway `whoami` container, removed afterwards. Through Cloudflare the app reads the visitor's address and ignores a faked one. Sent straight to the server, the request never connects (§ 20), so Traefik's own replacement was not tested again. `/prod-check` all green                                                                                                                                                        |
| 2026-12-12 | Test data removed before the first real event: the archived event `Upload test` (R5's cover-upload check) and its ticket type, in one transaction that would roll back unless exactly that event went and both tables ended empty. Checked: `events` and `ticket_types` 0; no orders, tickets or other event data existed. Its cover deleted from the media bucket by the owner (`events/<id>/`)                                                                       |

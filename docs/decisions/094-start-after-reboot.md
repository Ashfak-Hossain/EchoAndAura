---
id: ADR-094
title: A boot service starts the containers Docker could not
date: 2026-12-11
status: accepted
area: Infrastructure and deploys
supersedes: []
extends: [ADR-036, ADR-063]
---

# ADR-094 — A boot service starts the containers Docker could not

**Context:** Traefik, `web` and `worker` are ordinary containers on
`dokploy-network`, which belongs to Docker Swarm. After a reboot, Docker can
try to start them before Swarm has made that network. The start fails once,
and no restart policy retries it, so every domain stays down until someone
logs in. It depends on timing, so one good reboot proves nothing. Dokploy
saw this too: its install script now adds `dokploy-traefik.service`, which
waits for the network and starts Traefik. It doesn't start the app behind
it, and it isn't on a server installed before the change, like ours.

**Decision:** Ansible's `dokploy` role installs a service of our own. At
boot, and whenever Docker restarts, it runs
[start-stopped-containers](../../ops/ansible/roles/dokploy/files/start-stopped-containers).
It waits up to three minutes for the network, then spends up to three more
starting what Docker could not, and fails if one still won't start. It starts a
container only if all three hold:

- it has run before (`exited`). A deploy leaves `web` and `worker` `created`
  while `migrate` runs, and after it fails. Starting them then would run the
  app on a database that was not migrated.
- its restart policy is `always` or `unless-stopped`. Swarm's own containers
  and `migrate` have `no`.
- its last start failed: Docker left an error on it (`.State.Error`). A start
  that works clears the error, and a stop by hand doesn't set one, so `web`
  and `worker` stay down while a backup is being restored
  ([RUNBOOK](../RUNBOOK.md)).

It keeps Dokploy's name for the unit. On a new server the script writes
Dokploy's version first, and Ansible replaces it, so there is only ever one.

**Rejected:**

- Dokploy's unit as it is: Traefik would be up with no site behind it.
- Starting every stopped container that should be running: it can't tell a
  failed start from someone stopping the site on purpose, and a reboot in the
  middle of a restore would put the app back on the database being replaced.
- Naming the three containers in the script: the app's names carry Dokploy's
  random suffix, which changes with each new server.
- Making Traefik and the app Swarm services, which Swarm starts itself:
  Dokploy manages Traefik as a container, and the compose file would have to
  become a stack, for one boot problem.

**Consequences:** A container that failed to start and was then "stopped"
still carries its error, so the service starts it. Deploy it again first, or
remove it. The service depends on how Docker records a failed start (read in
the source of 28.5.0, the version held here, and proved on the lab VM), so test
it in the lab before moving to another Docker. If the service fails, nothing alerts by itself; the
uptime monitor sees the site down.

**Revisit when:** Docker waits for Swarm's networks before it starts
containers, Docker is upgraded, or the app stops running on Dokploy.

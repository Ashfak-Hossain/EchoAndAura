---
id: ADR-092
title: 'The rename to Ryyvex: code and docs first, live resources slice by slice'
date: 2026-12-09
status: accepted
area: Code structure and tooling
supersedes: []
extends: [ADR-089, ADR-091]
---

# ADR-092 — The rename to Ryyvex: code and docs first, live resources slice by slice

**Context:** The client renamed the product from Echo & Aura to Ryyvex, on
the new domain ryyvex.org. The old server died after 2026-11-26 and
production held no data, so the move is also a fresh start on a new VPS.
About 200 files named the old name: copy, code, tests, tooling, docs and
the Terraform that builds the live services. A single change can't rename
all of it. A Terraform resource renamed in code is destroyed and created
again when someone applies, and the server the docs describe doesn't exist
yet. The move is split into slices R1–R6 (notes/PHASES.md → "Ryyvex move").
This ADR records R1 and the rule the others follow.

**Decision:**

- **R1 renames everything that doesn't change a live service.** That
  means the copy in both languages, the code, the tests, the tooling
  (packages `ryyvex` and `@ryyvex/docs`, images `ryyvex-web` and
  `ryyvex-worker`, repository `Ashfak-Hossain/ryyvex`), local and CI
  names, the Claude commands, and the docs. In the UI the name stays
  lowercase, as `echoandaura` was (`SITE_NAME` in
  [src/lib/seo.ts](../../src/lib/seo.ts)). Prose says "Ryyvex".
- **Live names change in the slice that changes the service.** Until
  then they stay on an allowlist in
  [old-name.test.ts](../../tests/unit/old-name.test.ts), each entry naming
  its slice:
  - R2 (AWS): the Terraform under `ops/terraform/aws`, the `echoandaura`
    AWS CLI profile, and the drift role's OIDC subject.
  - R3 and R5 (Cloudflare): the Terraform under `ops/terraform/cloudflare`,
    the gate relay Worker (`relay/wrangler.toml`), the docs Pages project
    `echoandaura-docs`, and the Access team domain.
  - R4 (server): Dokploy's generated names (`echoandaura-db-ljctqy` and
    the like) and the old ssh alias and address in the guard hook.
  - Never: the Terraform state bucket `echoandaura-terraform-state`.
    Moving state is fiddly, and nobody outside sees the name.
- **The docs describe the target**, ryyvex.org and the new names, with a
  note at the top of each infra page while live resources still carry the
  old ones. History tables, ADR bodies, released CHANGELOG entries and
  `notes/` stay as written.
- **Email:** tickets come from `tickets@ryyvex.org`. Replies, security
  reports, conduct reports and licence questions go to one address,
  `support@ryyvex.org`. Most people who write in are buyers asking about
  a ticket or a payment, and the address tells them they're in the right
  place.
- **The share card is a ticket stub** on a marigold ground
  (`src/app/(measured)/opengraph-image.tsx`).
  [BRAND.md](../BRAND.md) keeps marigold as an accent and allows this one
  exception, only in this layout.
- **Only Dhaka in the copy.** The shows are in Dhaka, so the copy no
  longer says "Dhaka and Chattogram". Test data with a Chattogram venue
  stays, because it tests address parsing, not copy.
- **The licence holder trades as Ryyvex** ([LICENSE](../../LICENSE)). The
  old names stay listed among the names LICENSE protects, because
  echoandaura.com still redirects and both names are the holder's.
- **The old name can't come back by accident.**
  [old-name.test.ts](../../tests/unit/old-name.test.ts) checks every file
  git tracks for the old name in any spelling. It fails on a match outside
  the allowlist, and on an allowlist entry that no longer matches anything,
  so the list shrinks as R2–R6 land.

**Rejected:**

- One big change, Terraform included: an apply would delete and recreate
  the R2 buckets, the SES identity and the IAM users, all while the server
  doesn't exist yet. Each service moves when there's a reason to apply.
- Keeping the docs on the old names until each slice: for weeks they would
  describe a domain that's being given up, and every slice would rewrite
  the same pages twice.
- `hello@` for the contact address: friendly, but less clear for a buyer
  with a payment problem.

**Consequences:**

- **Until R2:** renaming the GitHub repository changes the OIDC subject
  ADR-089 trusts, so the weekly drift check fails until R2 updates the
  role's trust.
- **The repository is renamed on GitHub before R1 merges**, so that the
  first images carry the `ryyvex` provenance identity and link to it.
  GitHub redirects the old URLs.
- **Until R4:** Deploy fails, as it already does, because the old server
  is dead, and the image names it pushes are new. New GHCR packages start
  private; the owner makes them public once ([DEPLOY.md](../DEPLOY.md)).
- **The new server can't roll back past the rename:** older tags
  exist only under the old image names.
- **Ansible** reads the key at `~/.ssh/ryyvex_vps.pub` and writes to
  `/etc/ryyvex`. R4 starts from a fresh server, so nothing cleans up
  `/etc/echoandaura`.
- **Until R5:** the docs site publishes canonical URLs on
  docs.ryyvex.org before that host exists. Docs traffic is close to zero,
  so this was accepted rather than holding publication back.
- **Local stacks:** the container names change. One `docker compose up`
  recreates them, and the volumes keep their data. The dev container's
  project name changes too, so it starts with new, empty volumes. A local
  `.env` keeps its own database name. The app role is now `ryyvex_app`:
  the integration and e2e tests create it, and the lab restore drill needs
  it.
- **Redis:** the key prefixes are new, so the worker heartbeat and the
  revision keys start empty. The new server's Redis starts empty anyway.
- **Order references keep the `EA-` prefix** and the locale header stays
  `x-ea-locale`. Neither names the brand in words. Changing the prefix
  would change validation and every reference already printed in the docs,
  so it gets its own decision if the owner wants it.

**Revisit when:** a slice from R2 to R6 lands (its allowlist entries go),
or the name changes again.

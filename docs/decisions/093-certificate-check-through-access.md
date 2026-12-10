---
id: ADR-093
title: The certificate check passes Cloudflare Access on the dashboard's address
date: 2026-12-10
status: accepted
area: Security and auth
supersedes: []
extends: [ADR-050]
---

# ADR-093 — The certificate check passes Cloudflare Access on the dashboard's address

**Context:** The Dokploy dashboard sits behind Cloudflare Access (ADR-050),
and Cloudflare accepts the server only with a valid certificate (Full
strict). Traefik gets that certificate from Let's Encrypt, which checks that
we control the name by fetching a file under `/.well-known/acme-challenge/`
over plain HTTP. Access guards the whole host, that path included: it sends
the request to HTTPS and then to its sign-in page. Tested on 2026-12-10 on the
old address. Nobody noticed before, because the old server got its
certificate before Access existed and died about when the first renewal was
due. On the new server the first certificate could never be issued.

**Decision:** A second, narrower Access application covers only
`deploy.ryyvex.org/.well-known/acme-challenge`, with a policy that lets
everyone through (`dokploy_certificate` and `public` in
[access.tf](../../ops/terraform/cloudflare/access.tf)). Access applies the most
specific path, so the rest of the host keeps its sign-in.

The open path works over plain HTTP only, which is all Let's Encrypt needs. A
WAF rule (`ryyvex_waf_custom` in
[ryyvex.tf](../../ops/terraform/cloudflare/ryyvex.tf)) refuses it over HTTPS,
where the request would reach Dokploy with no sign-in in front of it.

**Rejected:**

- Issue the certificate first and put Access on afterwards: every renewal
  would fail, about every 60 days, and Cloudflare would then refuse the
  server.
- A Cloudflare Origin certificate (15 years, no renewals): a private key
  to create, store and paste into Dokploy by hand, and a different way of
  working from the site's own certificate. It is the fallback if the path
  rule turns out not to be reliable.
- DNS-based checks: Traefik would need a Cloudflare token that can edit our
  DNS, stored on the server.

**Consequences:** One path on the dashboard's host is open to everyone over
plain HTTP. Traefik answers it there and knows only the checks it started
itself. The WAF rule uses one of the free plan's five. The uptime
monitor doesn't see a failed renewal: it gets Access's redirect either
way. The first sign would be a failed deploy or Cloudflare's error 526.

**Revisit when:** a renewal fails, Traefik changes how it gets certificates,
or Dokploy moves to another host.

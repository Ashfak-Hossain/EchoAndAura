# Cloudflare

Status: ACTIVE · Owner: Evan · Last updated: 2026-12-11

> **The Ryyvex move ([ADR-092](../decisions/092-ryyvex-rename.md)).** ryyvex.org has been live since 2026-12-11. Still to come: R6 removes what is left of the old domain (`old_zone.tf`) and gives ryyvex.org its own Search Console entry.

Cloudflare holds the **domain** (registrar + authoritative DNS), receives
mail for `support@` (**Email Routing**), holds event cover images
(**R2**), and checks for bots on the public forms
(**Turnstile**, ADR-048). Pages serves the static developer docs (ADR-065);
Cloudflare does not run the ticketing app. Every DNS record that
exists is in the table below — if a record is not here, it should not be
in the zone. `pnpm infra:check` resolves each one.

Sign-in: one account, owned by Raj's login (Bitwarden item `Cloudflare`),
holding ryyvex.org and, until it expires, the old domain. Since 2026-10-03 the developer is a member with their own
login (Super Administrator, own 2FA): no shared password, and the audit
log shows who changed what. Both logins have 2FA.

---

## Domain

| Item        | Value                                                         |
| ----------- | ------------------------------------------------------------- |
| Zone        | `ryyvex.org`                                                  |
| Registrar   | Cloudflare Registrar (auto-renew on; WHOIS redaction default) |
| Nameservers | `elisa.ns.cloudflare.com`, `vicky.ns.cloudflare.com`          |
| Plan        | Free                                                          |

## DNS — the authoritative record list

**Terraform owns the records marked _TF_** (`ryyvex.tf` in
`ops/terraform/cloudflare/`, ADR-062; `old_zone.tf` holds the old domain,
its site and dashboard records parked at `192.0.2.1`). Change those in code, never in the dashboard;
see [TERRAFORM.md](TERRAFORM.md). The rest are read-only in Cloudflare:
another Cloudflare product made them and edits them (Email Routing, Email
Service, R2, the relay Worker).

All mail records are **DNS only** (grey cloud). Proxying a DKIM CNAME or
an MX host breaks it silently. Everything a browser opens is proxied.
`deploy`, the Dokploy dashboard, was DNS only until 2026-09-29. It is
proxied now (ADR-045): the server answers web traffic from Cloudflare
only, so a DNS-only record would lead nowhere. A WAF custom rule keeps
Cloudflare's challenges off `deploy`'s `/api/*`, where GitHub's deploy
call goes ([SERVER.md § 20](SERVER.md)). Let's Encrypt's check reaches
Traefik through Cloudflare, on a path Access leaves open
([ADR-093](../decisions/093-certificate-check-through-access.md)).

**Not on ryyvex.org yet:** the `google-site-verification` row. It is the
old domain's; Search Console gives ryyvex.org its own in R6.

| Type  | Name (relative)                               | Content                                                                | Proxy    | Owner / purpose                                                                                                                               |
| ----- | --------------------------------------------- | ---------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| CNAME | `qbpx5p6wazmzz56ccdbywlokfmmemw63._domainkey` | `qbpx5p6wazmzz56ccdbywlokfmmemw63.dkim.amazonses.com`                  | DNS only | **TF**. SES Easy DKIM (1 of 3) — signs outgoing mail                                                                                          |
| CNAME | `lapedzlayhtf2suupvhyc75utgu3boee._domainkey` | `lapedzlayhtf2suupvhyc75utgu3boee.dkim.amazonses.com`                  | DNS only | **TF**. SES Easy DKIM (2 of 3)                                                                                                                |
| CNAME | `6dvymudmqi7wkcznefi5vdey7wbjtn42._domainkey` | `6dvymudmqi7wkcznefi5vdey7wbjtn42.dkim.amazonses.com`                  | DNS only | **TF**. SES Easy DKIM (3 of 3)                                                                                                                |
| TXT   | `@`                                           | `v=spf1 include:_spf.mx.cloudflare.net ~all`                           | —        | SPF for the root domain, made by Email Routing. SES isn't in it: it sends from `mail`. **One SPF record only**, never add a second            |
| TXT   | `@`                                           | `google-site-verification=S3DYisjK96_Pj68G62eYa0CZZ3q8k8pM1_e4FaRmDWU` | —        | **TF**. Google Search Console owns the domain property (ADR-042). Bing imported the site from it. **Deleting it drops Search Console access** |
| TXT   | `_dmarc`                                      | `v=DMARC1; p=none; rua=mailto:support@ryyvex.org`                      | —        | **TF**. DMARC policy; reports to `support@`. Tighten to `p=quarantine` after a clean week (see runbook)                                       |
| MX    | `@`                                           | `route1.mx.cloudflare.net` (4), `route2…` (92), `route3…` (29)         | —        | Cloudflare Email Routing — inbound mail                                                                                                       |
| MX    | `mail`                                        | `feedback-smtp.ap-south-1.amazonses.com` (10)                          | —        | **TF**. SES custom MAIL FROM — bounces return to SES                                                                                          |
| TXT   | `mail`                                        | `v=spf1 include:amazonses.com ~all`                                    | —        | **TF**. SPF for the MAIL FROM subdomain (aligns SPF with the From domain)                                                                     |
| MX    | `cf-bounce`                                   | `route1.mx.cloudflare.net` (4), `route2…` (92), `route3…` (29)         | —        | Cloudflare Email Service bounces (ADR-057); added by Onboard Domain                                                                           |
| TXT   | `cf-bounce`                                   | `v=spf1 include:_spf.mx.cloudflare.net ~all`                           | —        | SPF for Cloudflare's envelope sender (aligns with the From domain)                                                                            |
| TXT   | `cf-bounce._domainkey`                        | `v=DKIM1; h=sha256; k=rsa; p=MIIBIjANBgkqh…` (2048-bit key)            | —        | Cloudflare Email Service DKIM — signs outgoing mail as `ryyvex.org`                                                                           |
| TXT   | `cf2024-1._domainkey`                         | `v=DKIM1; h=sha256; k=rsa; p=MIIBIjANBgkqh…`                           | —        | Cloudflare's own DKIM key for mail it sends or forwards as `ryyvex.org`; read-only, Cloudflare owns it                                        |
| A     | `@`                                           | `163.128.216.30`                                                       | Proxied  | **TF**. The site. Proxied: the origin answers Cloudflare only (ADR-045)                                                                       |
| CNAME | `www`                                         | `ryyvex.org`                                                           | Proxied  | **TF**. Redirects to the bare domain (Redirect rules)                                                                                         |
| A     | `deploy`                                      | `163.128.216.30`                                                       | Proxied  | **TF**. the Dokploy dashboard and its API (GitHub's Deploy workflow calls it). Added 2026-09-27; proxied 2026-09-29 (ADR-045)                 |
| R2    | `media`                                       | the `ryyvex-media` bucket                                              | Proxied  | public covers and sponsor logos (`R2_PUBLIC_URL`). Created and managed by R2's Custom Domains; edit it there, not in DNS. Added 2026-09-27    |
| AAAA  | `relay`                                       | `100::` (a Worker route)                                               | Proxied  | the gate relay Worker (ADR-058). Created by `wrangler`'s custom domain; read-only here                                                        |
| CNAME | `docs`                                        | `ryyvex-docs.pages.dev`                                                | Proxied  | **TF**. The developer docs, on Pages (ADR-065)                                                                                                |

Cloudflare also keeps a hidden `_cf-…` TXT for Email Routing ownership;
leave it.

### What authenticates what

```mermaid
flowchart LR
  subgraph out["Outbound (SES → inbox)"]
    from["From: tickets@ryyvex.org"]
    mf["MAIL FROM: …@mail.ryyvex.org"]
    dkim["DKIM signature\nd=ryyvex.org"]
  end
  cn["3 × _domainkey CNAME"] -->|public keys| dkim
  spfmail["TXT mail: spf1 include:amazonses.com"] -->|SPF pass, aligned| mf
  mxmail["MX mail → feedback-smtp…amazonses.com"] -->|bounces| mf
  dmarc["TXT _dmarc: p=none"] -->|DKIM aligned OR SPF aligned = pass| from
  subgraph in["Inbound (world → support@)"]
    mxroot["MX @ → route1/2/3.mx.cloudflare.net"] --> routing["Email Routing\nsupport@ → organizer Gmail"]
    spfroot["TXT @: spf1 include:_spf.mx.cloudflare.net"] -.->|forwarded mail passes SPF| routing
  end
```

- **DKIM** is what makes DMARC pass; it is signed by SES with keys the
  three CNAMEs publish. Losing a CNAME = Gmail spam folder within hours.
- **SPF on `@`** covers the mail Cloudflare forwards. SES isn't in it:
  its envelope sender is on `mail.`, which has its own SPF and MX.
- **DMARC `p=none`** = report only. It still lets Gmail show "signed by
  ryyvex.org". `quarantine` is the goal once reports are clean.

## Email Routing

| Item      | Value                                                                                           |
| --------- | ----------------------------------------------------------------------------------------------- |
| Where     | Account home → **Compute → Email Service → Email Routing** (moved out of the zone menu in 2026) |
| Address   | `support@ryyvex.org` → forwards to the organizer's Gmail (verified destination)                 |
| Catch-all | not configured (add one if `support@`/`info@` mail starts arriving)                             |
| Used by   | `EMAIL_REPLY_TO`, `ORGANIZER_CONTACT_EMAIL`, DMARC `rua`                                        |

Replies to any app email land in Gmail with the buyer's address intact;
replying from Gmail goes out as Gmail, not as `support@` (fine for now — a
"send as" alias needs SMTP, which SES can provide later).

## Email Sending limit

| Item        | Value                                                                      |
| ----------- | -------------------------------------------------------------------------- |
| Where       | Account home → **Compute → Email Service** (sending overview)              |
| Daily limit | **2,000 emails a day**, raised from 200 on 2026-10-12 (requested that day) |
| Counts      | every message the worker sends: order emails C1–C4 and sign-in links (C6)  |
| Past it     | sends are throttled; BullMQ retries them, nothing is dropped (ADR-057)     |
| Needs       | the **Workers Paid** plan ($5 a month, 3,000 emails included)              |

**Check the plan before tickets go on sale**, at Account home → Billing →
Subscriptions. Without Workers Paid, Cloudflare delivers only to addresses
verified in the account, so buyers get no email. After buying it: check that
the daily limit above still stands, then have the site email an address that
is **not** verified in the account.

What 2,000 buys: an order costs two emails (C1 + C2 when paid, C1 + C4 when
abandoned), plus a sign-in link when a buyer opens their tickets. Plan on
**about 800 orders a day** before the limit bites. Check the overview before
an on-sale; if an event could go past it, ask Cloudflare for more through the
limit-increase request form a few days ahead (the last request was answered
the same day).

## R2

Created 2026-09-27. R2 needs a payment method on the account even inside
the free tier (10 GB stored, free egress). Locally the same code talks to
**MinIO** from `docker-compose.yml`; only env vars differ (`R2_ENDPOINT`,
`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_URL`).

Two buckets, each with its own key. The web app's key sits on a
public-facing server; if it leaked, it could touch covers but never the
backups.

| Item                                                                      | `ryyvex-media`                                                        | `ryyvex-backups`                                           |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------- |
| Holds                                                                     | event covers, sponsor logos                                           | Postgres backups (Dokploy)                                 |
| Location                                                                  | automatic, hint Asia-Pacific; Standard class                          | same                                                       |
| Public access                                                             | custom domain `media.ryyvex.org` (proxied); `r2.dev` URL **disabled** | **none**: no custom domain, no `r2.dev`, no CORS           |
| CORS                                                                      | the policy below                                                      | none                                                       |
| Key (Account API token, Object Read & Write, this bucket only, no expiry) | `ryyvex-media-app` → Bitwarden `Cloudflare R2 token`                  | `ryyvex-backups` → Bitwarden `Cloudflare R2 backups token` |
| Used by                                                                   | web (presigned uploads, logo writes), worker                          | Dokploy's backup job                                       |

The endpoint for both is `https://<account-id>.r2.cloudflarestorage.com`,
without the bucket name (the app uses path-style addressing). It is kept in
Bitwarden with each key, not here.

**CORS on `ryyvex-media`.** The browser uploads a cover straight to
R2 with a presigned `PUT` (ADR-007), so R2 must accept that one request
from the site and nothing else:

```json
[
  {
    "AllowedOrigins": ["https://ryyvex.org"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["Content-Type"],
    "MaxAgeSeconds": 3600
  }
]
```

The presigned URL is bound to the file's type and size and expires after
5 minutes; CORS is the second lock, not the only one. If `SITE_URL` ever
changes, change `AllowedOrigins` with it, or every cover upload fails in
the browser.

**Checked 2026-09-27** (from outside): a file by its exact name returns
`200` through Cloudflare; the bucket root and `?list-type=2` return `404`
(nobody can list it); an unsigned `PUT` returns `401`; the backups bucket
has no public name.

How uploads work end-to-end: [../systems/STORAGE.md](../systems/STORAGE.md)
(written with Phase 6) and ADR-007.

## Security rules (WAF)

Security → WAF → Custom rules. Free plan: up to 5 rules.

**Terraform** (ADR-062): `ryyvex_waf_custom` in `ops/terraform/cloudflare/rules.tf`. Terraform owns the whole list: a rule added only in the dashboard is deleted by the next apply.

In this order:

| Rule                                        | Expression                                                                                                                                                                                                               | Action                                                                                     | Why                                                                                                                                                                                             |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `deploy API - no challenges`                | `(http.host eq "deploy.ryyvex.org" and starts_with(http.request.uri.path, "/api/"))`                                                                                                                                     | Skip: remaining custom rules, Browser Integrity Check, Security Level, User Agent Blocking | GitHub's deploy call is a script, not a browser; a challenge would fail every deploy. Dokploy's API key still guards it (ADR-045)                                                               |
| `deploy - certificate check over http only` | `(http.host eq "deploy.ryyvex.org" and ssl and starts_with(lower(http.request.uri.path), "/.well-known/acme-challenge"))`                                                                                                | Block                                                                                      | Access leaves this path open for Let's Encrypt, which asks over plain HTTP. Over HTTPS it would reach Dokploy with no sign-in ([ADR-093](../decisions/093-certificate-check-through-access.md)) |
| `block scanners`                            | `(http.host eq "ryyvex.org" and (starts_with(http.request.uri.path, "/wp-") or ends_with(http.request.uri.path, ".php") or starts_with(http.request.uri.path, "/.env") or starts_with(http.request.uri.path, "/.git")))` | Block                                                                                      | Bots probing for WordPress, PHP and leaked files. The app has none of these; refusing them at the edge keeps them off the server and out of the logs (ADR-050)                                  |
| `emergency - outside Bangladesh`            | `(http.host eq "ryyvex.org" and ip.src.country ne "BD" and not starts_with(http.request.uri.path, "/_next/"))`                                                                                                           | Managed Challenge. **Off**: switch it on only during an attack                             | One click during a flood from abroad: visitors outside Bangladesh get a Cloudflare check first. [RUNBOOK → The site is under attack](../RUNBOOK.md#the-site-is-under-attack) (ADR-050)          |

Bot Fight Mode (Security → Bots) stays **off**: on the free plan it can't
be skipped for a path, and it would challenge the deploy call.

### Rate limiting (ADR-047)

Security → WAF → Rate limiting rules. The configured rule matches host and
URL path, is counted per IP over 10 seconds, and blocks for 10 seconds.

**Terraform** (ADR-062): `ryyvex_rate_limit` in `ops/terraform/cloudflare/rules.tf`. Change it there and apply; a change made in the dashboard is undone by the next apply.

| Rule                   | Expression                                                                               | Rate                        | Action         | Why                                                                                           |
| ---------------------- | ---------------------------------------------------------------------------------------- | --------------------------- | -------------- | --------------------------------------------------------------------------------------------- |
| `requests per address` | `(http.host ne "docs.ryyvex.org" and not starts_with(http.request.uri.path, "/_next/"))` | 150 requests / 10 s, per IP | Block for 10 s | Protects the origin's in-flight budget without counting static docs served by Pages (ADR-065) |

- **What counts:** pages, link prefetches, form posts, `/api/*`, `/door`
  calls on matched hosts. The exact `docs.ryyvex.org` host is excluded;
  other hosts keep the existing budget and action. Everything under `/_next/` is left out:
  scripts and styles Cloudflare serves from cache, and resized covers
  Next serves from its own disk cache.
- **Why 150:** a person browsing makes a page request plus a few
  prefetches per link on screen, a few dozen per 10 s at most. Many
  buyers can share one address on a mobile network (CGNAT), so the limit
  sits well above one person. At 15 a second, one address uses a small
  share of the 100 requests in flight.
- **Blocked visitors** get Cloudflare's 429 page for 10 seconds, then
  are let back in.
- **Event night:** door phones and admins at the venue may share one
  address; scanning is about one request per scan, far under the limit.

## Developer docs (ADR-065)

`docs.ryyvex.org` serves the public learning collection from the static
Direct Upload project `ryyvex-docs`, not the VPS. Terraform owns the
project, its Pages domain association and the proxied DNS CNAME. GitHub's
separate **Publish docs** workflow uploads a checked CI export; Cloudflare
does not build the site and has no app credentials or runtime bindings.

On the old domain, production hosting and live HTTPS/browser checks were
confirmed on 2026-10-08. The owner applied both reviewed hosting stages and
explicitly confirmed `No changes` plans. ryyvex.org's own project and host
followed on 2026-12-11. Until R6 removes the old host, keep
`TF_VAR_docs_custom_domain_enabled=true` locally. PR #71's approved preview and post-merge production publication
passed live checks; older history entries precede that preview evidence.
D3B1's first production run confirmed merge `89f0ac2`. D3B2 uses that public,
credential-free evidence to filter known non-runtime-only changes. Its first
post-merge skip passed at PR #73's merge `7b5bfcc`: Deploy run 37752597485
succeeded with `images` skipped, and Publish docs run 37752597640 succeeded.
Fresh public checks confirmed docs source `7b5bfcc` and healthy application
web/worker still at `89f0ac2`. Neither slice changes Cloudflare resources.
See [Publishing the developer docs](DOCS_PUBLICATION.md) for evidence, protected
environment setup and rollback instructions.

## Cloudflare Access (ADR-050)

Zero Trust (free plan, up to 50 users) puts an email check **in front of**
the admin area and the Dokploy dashboard: Cloudflare asks for an email
address and sends a one-time code to it, and only listed addresses get
through. Behind it, the admin still signs in with password + 2FA
(ADR-049); Dokploy with its own login + 2FA.

| Setting                           | Value                                                                                                                                                                               |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Team domain                       | `ryyvex.cloudflareaccess.com` (Zero Trust → Settings → Custom pages / General) → `CF_ACCESS_TEAM_DOMAIN`                                                                            |
| Login method                      | One-time PIN (email). Cloudflare sends it, not our SES                                                                                                                              |
| App **Admin**                     | Self-hosted, `ryyvex.org/admin` (covers everything under it). Session **1 week**                                                                                                    |
| Admin policy                      | Allow — Emails: the developer and Raj (the addresses are in Bitwarden `Cloudflare Access`, not here: this repo is public)                                                           |
| Admin AUD tag                     | App → Overview → Application Audience (AUD) Tag → `CF_ACCESS_AUD` in Dokploy                                                                                                        |
| App **Dokploy**                   | Self-hosted, `deploy.ryyvex.org`. Session **1 week**                                                                                                                                |
| Dokploy policies                  | Allow — Emails: the developer and Raj. **Service Auth** — service token `github-deploy`                                                                                             |
| App **Dokploy certificate check** | `deploy.ryyvex.org/.well-known/acme-challenge` only. Policy `public` (Bypass, everyone), so Let's Encrypt gets in ([ADR-093](../decisions/093-certificate-check-through-access.md)) |
| Service token                     | `github-deploy` → GitHub repo secrets `CF_ACCESS_CLIENT_ID` / `CF_ACCESS_CLIENT_SECRET` (+ Bitwarden)                                                                               |

**Why the server checks too.** Origin lockdown (ADR-045) lets only
Cloudflare's addresses in, but they are shared with every Cloudflare
customer. With `CF_ACCESS_TEAM_DOMAIN` + `CF_ACCESS_AUD` set, the web
refuses any `/admin` request without a token signed for the Admin app
(`src/lib/cf-access.ts`). Empty = check off.

**Not behind Access:** `/door` (the gate scanner must work offline at the
venue with a gate pass), the public site, `/api/*`. Dokploy can't check
the token itself; its own login + 2FA stay.

### Set up (once)

In this order, so nothing locks out:

1. **Zero Trust** (dashboard sidebar) → choose a team name, e.g.
   `ryyvex` → **Free** plan (it may ask for the card already on file
   for R2; nothing is charged up to 50 users).
2. Settings → Authentication → Login methods → **One-time PIN** is there
   by default; keep it.
3. Access → Service auth → **Create service token** `github-deploy`,
   duration **Non-expiring** (or 1 year + a calendar reminder). Copy the
   Client ID and Secret once → Bitwarden `Cloudflare Access` → GitHub repo
   → Settings → Secrets → Actions: `CF_ACCESS_CLIENT_ID`,
   `CF_ACCESS_CLIENT_SECRET`.
4. Access controls → Applications → **Add** → Self-hosted → name `Dokploy`, domain
   `deploy.ryyvex.org`, session 1 week. Policies: `developer` (Allow,
   Emails = the developer's and Raj's) and `github deploy` (**Service Auth**, service
   token `github-deploy`). Save. Then run Actions → Deploy → **Run
   workflow** once: it must still deploy.
5. Access controls → Applications → **Add** → Self-hosted → name `Admin`, domain
   `ryyvex.org`, path `admin`, session 1 week. Policy `admins`
   (Allow, Emails = the developer's and Raj's). Save. Open
   `https://ryyvex.org/admin` in a private window: Cloudflare's
   email page must come first.
6. Copy the Admin app's **AUD tag** and the team domain into Dokploy →
   Environment: `CF_ACCESS_AUD`, `CF_ACCESS_TEAM_DOMAIN` → **Deploy**.
   From now on the server refuses `/admin` without the Access token.

### Change it later

**Terraform** (ADR-062, since 2026-10-05): both apps and the three
policies are in `ops/terraform/cloudflare/access.tf`. The email lists are
not in the repo (it is public): they come from `.env` as
`TF_VAR_access_admin_emails` and `TF_VAR_access_developer_emails`, JSON
lists, kept in Bitwarden `Cloudflare Access` too. A plan shows them as
`(sensitive value)`. Change these in code or `.env`, then
`pnpm tf:cloudflare apply`; a dashboard edit is undone by the next apply.

- **Add or remove an admin's email:** edit `TF_VAR_access_admin_emails`
  in `.env` (and Bitwarden) → `pnpm tf:cloudflare plan` shows `admins`
  changing → apply. Effective at once for new logins; to cut someone off
  immediately, also Zero Trust → My Team → Users → the user → **Revoke
  session** (not Terraform's). Remember the admin account itself
  (`admin:create`, or removing the role) is separate.
- **Change who reaches Dokploy:** the same, with
  `TF_VAR_access_developer_emails` (the `developer` policy).
- **Session length:** `session_duration` in `access.tf` (on the app and
  its policy). Shorter = more email codes.
- **Rotate the service token** (hand-made, not Terraform's: its secret
  must stay out of state): Access → Service auth → `github-deploy` →
  Refresh → update both GitHub secrets + Bitwarden → Run workflow once.
  Refresh keeps the token's id. If you ever make a new token instead, put
  its id in `access.tf` (`github_deploy_service_token_id`) and apply.
- **Raj's or the developer's email changes:** add the new address
  first, sign in once, then remove the old one.

### Switch it off in an emergency

Access is broken or misconfigured and nobody gets into `/admin`: Dokploy
→ Environment → empty `CF_ACCESS_AUD` → **Deploy** (turns the server
check off), then fix or delete the `Admin` app in Zero Trust. Locked out
of Dokploy by its own Access app: Zero Trust → Access controls → Applications →
`Dokploy` → delete (or add your new email) — that page is behind the
Cloudflare account login, not Access.

The dashboard is the right tool in an emergency. Afterwards, make the
code match before anyone applies: a plan will want to put back what was
deleted or changed. If an app was deleted, the next apply recreates it
with a **new AUD tag**; for `Admin`, copy that into `CF_ACCESS_AUD` in
Dokploy and deploy, or the web refuses every admin.

## DNSSEC

**Terraform** (ADR-062): `cloudflare_zone_dnssec.ryyvex` in
`ops/terraform/cloudflare/ryyvex.tf`, with `prevent_destroy`. Change it there and apply; a change made in the dashboard is undone by the next apply.

DNS → Settings → DNSSEC → **Enable**. The registrar is Cloudflare too, so
the DS record is published for us; the status turns **Active** within
about an hour (`dig +short DS ryyvex.org` then answers). It signs
our DNS answers, so nobody can forge them on the way to a visitor (point
the site or the mail records elsewhere).

## Redirect rules

Rules → Redirect Rules → `Redirect from WWW to root`: a request to
`www.ryyvex.org/<path>` gets a **301** to `https://ryyvex.org/<path>`,
query string kept. One address for the site: `SITE_URL` and canonical URLs
use the bare domain. It only works while the `www` record stays **proxied**.
Made 2026-09-27 from Cloudflare's template; it was missing from this page
until Terraform found it (2026-10-05).

**Terraform** (ADR-062): `ryyvex_redirect` in `ops/terraform/cloudflare/rules.tf`. Change it there and apply; a change made in the dashboard is undone by the next apply.

**Check it:** `curl -sI https://www.ryyvex.org/faq?x=1 | grep -iE '^(HTTP|location)'`
→ `301` and `location: https://ryyvex.org/faq?x=1`.

**The old domain** redirects the same way until it expires on 2027-09-18:
the bare domain and `www` to `ryyvex.org/<path>`, its `docs` host to
`docs.ryyvex.org/<path>`. The rules are `redirect` in
`ops/terraform/cloudflare/old_zone.tf`, and the old records must stay
**proxied** too. `pnpm infra:check` tests every redirect.

## Cache rules (ADR-056)

Public pages are served from the Cloudflare edge for 30 seconds to
visitors who are not signed in. Caching → Cache Rules →
`public pages for anonymous visitors`.

**Terraform** (ADR-062): `ryyvex_cache` in `ops/terraform/cloudflare/rules.tf`. Change it there and apply; a change made in the dashboard is undone by the next apply.

```
(http.host eq "ryyvex.org"
 and not http.cookie contains "better-auth"
 and (http.request.uri.path in {"/" "/events" "/archive" "/about" "/faq" "/terms" "/privacy" "/refund" "/contact"}
      or (starts_with(http.request.uri.path, "/events/")
          and not ends_with(http.request.uri.path, "/register"))))
```

- **Cache eligibility:** Eligible for cache
- **Edge TTL:** Ignore cache-control header and use this TTL, **30 seconds**;
  status code TTL **500-526 → No cache** (526 is the highest the free plan offers, and the highest Cloudflare uses) (an error page is never kept)
- **Browser TTL:** Respect origin TTL (browsers still get `no-store`)
- **Cache key:** default (the query string is part of it)

A page goes on this list only if it renders the same for every anonymous
visitor and sets no cookie (ADR-056; `tests/e2e/public-edge-cache.spec.ts`
checks the cookie half). Never add `/register`, `/orders`, `/tickets`,
`/account`, `/admin`, `/door` or `/api`.

**Check it:** `curl -sI https://ryyvex.org/faq | grep -i cf-cache-status`
twice: `MISS` (or `EXPIRED`) then `HIT`. With
`-H 'Cookie: better-auth.x=1'`: `DYNAMIC`.

**Switch it off:** `enabled = false` on the rule in `rules.tf`, then apply. Nothing in the app depends on it;
pages go back to ~170 ms first byte.

## Gate relay (ADR-058)

The Worker `ryyvex-relay` at `relay.ryyvex.org`: one Durable
Object room per event that passes check-ins between door phones live, and
keeps doing so when our server is down. Code and config in `relay/`
(`wrangler.toml`). Deployed by hand, never by CI.

**Every wrangler command below needs `--env-file=/dev/null`.** Without it, wrangler
reads Terraform's `CLOUDFLARE_API_TOKEN` from `.env`, uses that instead of
your own login, and refuses to log in.

**Set up (once):**

1. `pnpm exec wrangler login --env-file=/dev/null`: the browser opens; sign in as yourself and
   allow. (Only your laptop holds this login.)
2. `pnpm relay:deploy --env-file=/dev/null`: uploads the Worker, creates the room class, and
   attaches the custom domain `relay.ryyvex.org` (Cloudflare adds its
   DNS record and certificate itself).
3. Make the shared secret and keep it in Bitwarden as **`Gate relay
secret`**: `openssl rand -base64 48 | tr -d '\n/+=' | cut -c1-48`.
4. Give it to the Worker, pasting it when asked. It applies at once:

   ```sh
   pnpm exec wrangler secret put RELAY_SECRET -c relay/wrangler.toml --env-file=/dev/null
   ```

5. Give the same secret to the app: Dokploy → the compose app →
   Environment: `RELAY_URL=https://relay.ryyvex.org` and
   `RELAY_SECRET=<the same>` → Deploy. (The compose file passes both to the
   web, which signs passes, and the worker, which delivers announcements.)

**Check it:** `curl https://relay.ryyvex.org/health` says `ok`; a
door phone shows **Live** next to the count within a few seconds.

**Change the code:** merge, then `pnpm relay:deploy --env-file=/dev/null`
again — never during an event: a change to the room's tables rebuilds every room empty. Phones
reconnect by themselves and re-send what they claimed.

**Logs:** the relay's invocation logs are off (`wrangler.toml`): a door
phone's pass rides in a request header and must not land in Cloudflare's
logs. Errors still show in Workers → `ryyvex-relay` → Logs.

**Rotate the secret:** new secret in Bitwarden → step 4 → step 5. Phones
reconnect with the pass from their next list download (within a minute);
until then they fall back to the status ping.

**Switch it off:** remove `RELAY_URL` and `RELAY_SECRET` in Dokploy and
deploy. The door works as before ADR-058, sharing by the ping alone. The
Worker can stay, unused.

## Web Analytics (ADR-077)

Cookieless visit counts: page views, referrers, countries, browsers and
Core Web Vitals, in the dashboard under Analytics & Logs → Web Analytics.

**Terraform** (ADR-062): `ops/terraform/cloudflare/analytics.tf` owns the
site, with **automatic setup off** (`auto_install = false`). Never switch
it on in the dashboard: Cloudflare would inject its script into every page,
our CSP blocks it, and it would reach the ticket and order pages the app
leaves unmeasured. The app adds the beacon itself, with the page's nonce,
on the measured pages only (`src/lib/web-analytics.ts`).

**Set up (once):**

1. The `terraform` token: tick **Account Settings → Read**, and **Edit**
   as well for this apply only (TERRAFORM.md → The Cloudflare token).
2. `pnpm tf:cloudflare plan`: expect `1 to add, 0 to change, 0 to destroy`
   (the site). If the apply later says the site already exists, the zone
   was enabled in the dashboard first: import it instead (TERRAFORM.md).
3. `pnpm tf:cloudflare apply`, then
   `pnpm tf:cloudflare output -raw web_analytics_token`. Untick the
   token's Account Settings → Edit; a new `plan` says no changes.
4. Dokploy → the compose app → Environment:
   `CF_WEB_ANALYTICS_TOKEN=<the token>` → Deploy. The token is public (it
   is in the page source), so it is not kept in Bitwarden.

**Check it:** the home page's source has a `beacon.min.js` script with a
`nonce` and `data-cf-beacon`; a ticket page's source has none; the browser
console shows no CSP error. From the home page, Find my order opens with a
full page load (the Network tab shows a document request), and so does
Back to the home page: the measured pages are a root layout of their own
(ADR-079), so the beacon never shares a page with an unmeasured one. From
a ticket page, open Events in a new tab: its
request's `Referer` is the origin only. Visits appear in the dashboard
within minutes.

**Switch it off:** clear `CF_WEB_ANALYTICS_TOKEN` in Dokploy and deploy.
The beacon and its CSP entry go with it.

## Email Address Obfuscation: keep it off

**Terraform** (ADR-062): `ryyvex_email_obfuscation` in
`ops/terraform/cloudflare/ryyvex.tf`. A plan shows it if someone switches it back on. Change it there and apply; a change made in the dashboard is undone by the next apply.

Security → Settings → Email Address Obfuscation is **off** (2026-10-04).
When on, Cloudflare rewrites addresses in the HTML and injects a decoder
script: our CSP blocks the script, and the rewritten HTML no longer
matches what React renders, so every page fails hydration (React #418).
It hid nothing either: the address is plain in the page's RSC data.

## Turnstile

The bot check on five public forms: registration, Find my order, buyer
sign-in, admin login, admin forgot password (ADR-048), on the free
plan. The browser solves a challenge from Cloudflare's script; the
web sends the token to siteverify with the secret before doing anything.

| Item          | Value                                                                                  |
| ------------- | -------------------------------------------------------------------------------------- |
| Widget        | `ryyvex forms`                                                                         |
| Hostnames     | `ryyvex.org` (the server also checks the solved-on host against `SITE_URL`'s host)     |
| Mode          | Managed (the widget renders `interaction-only`: most visitors never see it)            |
| Pre-clearance | No                                                                                     |
| Keys          | Bitwarden `Cloudflare Turnstile` → Dokploy, the compose app's Environment              |
| Used by       | web only: `TURNSTILE_SITE_KEY` (public, sent to every browser), `TURNSTILE_SECRET_KEY` |

**Create the widget (once).** Cloudflare dashboard → **Turnstile** (in
the account menu; search "Turnstile" if it has moved) → **Add widget**:

1. Widget name `ryyvex forms`.
2. Hostname management → add `ryyvex.org`. Not `localhost`: dev and
   the e2e suite use Cloudflare's test keys, which need no widget.
3. Widget mode **Managed**.
4. Pre-clearance **No**: the forms check their own token; a clearance
   cookie for the rest of the site would add nothing.
5. **Create**, then copy the **Site Key** and **Secret Key** into a new
   Bitwarden item `Cloudflare Turnstile`.
6. Dokploy → the compose app → Environment → `TURNSTILE_SITE_KEY` and
   `TURNSTILE_SECRET_KEY` → save. Both must be there **before** the
   change that reads them is merged ([DEPLOY.md](../DEPLOY.md)), or the
   deploy fails.

Analytics (Turnstile → the widget) show solves and failures per hostname
and action; the action names are in `TURNSTILE_ACTIONS`
(`src/lib/turnstile-config.ts`).

## Runbooks

### Add or change a DNS record

Zone → DNS → Records. Type the **relative** name (`mail`, not
`mail.ryyvex.org` — either is accepted, but be consistent). Mail
records: proxy off. Then update the table above in the same commit and
run `pnpm infra:check` — `dig` sees Cloudflare changes within a minute.

### Tighten DMARC (after ~1 week of sending)

Zone → **Email → DMARC Management** shows per-source pass/fail from the
reports arriving at `support@`. When every source is SES/Cloudflare and
passing: edit the `_dmarc` TXT to `v=DMARC1; p=quarantine; rua=mailto:support@ryyvex.org`.
Later `p=reject`. Never set `reject` on the same day as a DNS change.

### SES re-verification (new DKIM tokens)

Only if the SES identity is deleted and recreated (new region/account):
SES shows three new tokens → add three new CNAMEs, wait for Verified,
then delete the old three. Same for MAIL FROM if the region changes
(the MX host is region-specific).

### Rotate an R2 key

R2 → Manage API tokens → create a new Account API token with the same
scope (Object Read & Write, that one bucket) → update Bitwarden →

- **media key:** Dokploy → the compose app → Environment →
  `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` → Deploy → upload a cover in
  the admin to prove it;
- **backups key:** Dokploy → Settings → S3 Destinations → the R2 entry →
  Test → run a manual backup;

→ then delete the old token.

### Rotate the Turnstile secret

Turnstile → `ryyvex forms` → Settings → **Rotate secret key**
(Cloudflare keeps the old one valid for a short while; it says how
long) → update Bitwarden `Cloudflare Turnstile` → Dokploy → the compose
app → Environment → `TURNSTILE_SECRET_KEY` → **Deploy** → send Find my
order with a made-up reference (`EA-7K3M9Q`) and any valid mobile: it
must say no order matches, not the bot message. The site key does not change.

### Lose access to the Cloudflare account

Registrar transfer lock is on and the domain auto-renews from the card on
the account; losing the login does not lose the domain. Recovery is via
Cloudflare's account recovery with the 2FA backup codes in Bitwarden.

## Verify

```bash
dig +short NS ryyvex.org                                  # elisa and vicky.ns.cloudflare.com
dig +short DS ryyvex.org                                  # one line once DNSSEC is active
dig +short CNAME <token1>._domainkey.ryyvex.org   # …dkim.amazonses.com
dig +short TXT ryyvex.org | grep spf1                      # exactly one line
dig +short TXT _dmarc.ryyvex.org
dig +short MX ryyvex.org                                   # three route*.mx.cloudflare.net
dig +short MX mail.ryyvex.org                              # feedback-smtp.ap-south-1.amazonses.com
dig +short TXT mail.ryyvex.org
dig +short A deploy.ryyvex.org                             # Cloudflare addresses (proxied), never 163.128.216.30
curl -s -o /dev/null -w '%{http_code}\n' https://media.ryyvex.org/            # 404: the bucket can't be listed
curl -s -o /dev/null -w '%{http_code}\n' -X PUT -d x https://media.ryyvex.org/x # 401: no unsigned uploads
```

and a mail to `support@ryyvex.org` from any outside account arrives in
the organizer's Gmail within a minute.

## Search engines

The app serves `robots.txt`, `sitemap.xml` and structured data itself
(ADR-042). Two things live outside the code:

- **Cloudflare's managed robots.txt** (Security → Bots, or AI Crawl
  Control, depending on the dashboard version) was serving a
  comments-only `robots.txt` before the app had one. With it on,
  Cloudflare adds its content-signals comments to ours. Check that
  `https://ryyvex.org/robots.txt` shows the app's `Disallow` lines
  and the `Sitemap:` line.
- **Google Search Console** (done 2026-09-29 for the old domain; R6 does
  it for this one): a Domain property for `ryyvex.org`, verified by the `google-site-verification` TXT on
  `@` (record table above). The sitemap `https://ryyvex.org/sitemap.xml`
  was submitted, with status Success.
- **Bing Webmaster Tools** (the same): imported from Search
  Console, verification and sitemap included. Bing's index also feeds
  Copilot and DuckDuckGo.
- **When an event is published:** it joins the sitemap on its own. For
  faster indexing, use Search Console → URL Inspection → Request
  indexing. Check it with the Rich Results Test
  (https://search.google.com/test/rich-results), which should find an
  Event with its offers.

## History

| Date       | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-09-20 | DKIM CNAMEs, SPF (merged Cloudflare + SES), DMARC `p=none`, MAIL FROM MX/TXT, Email Routing `hello@`                                                                                                                                                                                                                                                                                                                                                                               |
| 2026-09-27 | `deploy` A record (DNS only) for the Dokploy dashboard                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 2026-09-27 | R2 on (payment method added): buckets `echoandaura-media` (public at `media.`, CORS for presigned PUT) and `echoandaura-backups` (private), one scoped key each                                                                                                                                                                                                                                                                                                                    |
| 2026-09-29 | Google Search Console verification TXT on `@`; sitemap submitted to Google, Bing imported from it (ADR-042)                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-09-30 | WAF custom rule `deploy API - no challenges` (skip for `deploy` `/api/*`); `deploy` A record proxied; Bot Fight Mode confirmed off (ADR-045)                                                                                                                                                                                                                                                                                                                                       |
| 2026-09-30 | Rate limiting rule `requests per address`: path not under `/_next/`, 150 requests / 10 s per IP, block 10 s (the free plan's one rule, ADR-047)                                                                                                                                                                                                                                                                                                                                    |
| 2026-10-02 | Turnstile widget `echoandaura forms` (`echoandaura.com`, Managed, no pre-clearance), keys in Bitwarden + Dokploy (ADR-048)                                                                                                                                                                                                                                                                                                                                                         |
| 2026-10-03 | Zero Trust team `echoandaura.cloudflareaccess.com`; identity provider One-time PIN (apps use it only, instant auth); service token `github-deploy` → GitHub secrets; Access app `Dokploy` (`deploy.echoandaura.com`, policies `developer` + `github deploy`, 1 week; a Run workflow deploy got through); Access app `Admin` (`echoandaura.com/admin`, policy `admins`, 1 week); `CF_ACCESS_TEAM_DOMAIN` + `CF_ACCESS_AUD` in Dokploy → origin check on, sign-in verified (ADR-050) |
| 2026-10-03 | WAF `block scanners` (on, probes answer 403) and `emergency - outside Bangladesh` (off); DNSSEC enabled; DS record published the same day (`dig +short DS echoandaura.com` answers, key tag 2371)                                                                                                                                                                                                                                                                                  |
| 2026-10-03 | Members: developer added with their own login (Super Administrator) instead of sharing Raj's; both logins 2FA; API tokens reviewed (S4)                                                                                                                                                                                                                                                                                                                                            |
| 2026-10-04 | Cache rule `spike - cache faq for anonymous visitors` (`/faq`, no `better-auth` cookie, edge TTL 30 s): MISS → HIT, ~170 → ~50 ms first byte, CSP and navigation fine                                                                                                                                                                                                                                                                                                              |
| 2026-10-04 | Email Address Obfuscation off: the address was already plain in the RSC data, and the injected decoder broke CSP and hydration (React #418)                                                                                                                                                                                                                                                                                                                                        |
| 2026-10-04 | Cache rule widened and renamed `public pages for anonymous visitors` (ADR-056 expression; 500-526 no cache): all nine pages MISS → HIT, `/events/<slug>` cached, `/register`, `/orders`, `/account`, `/api` and any `better-auth` cookie DYNAMIC                                                                                                                                                                                                                                   |
| 2026-10-04 | Email Sending: Onboard Domain `echoandaura.com` (top level, no subdomain): `cf-bounce` MX ×3, SPF, DKIM added; the proposed `_dmarc` `p=reject` did **not** replace ours (`p=none` + `rua` kept, checked on the authoritative NS). Reputation Healthy, sending Enabled (ADR-057)                                                                                                                                                                                                   |
| 2026-10-05 | Email Sending live: account API token `echoandaura-worker-email` (Email Sending Edit, IPs `160.25.226.166` + `2001:df3:ad40::/48`). First send (sign-in link to a never-SES-verified Gmail): delivered in 12 s, SPF/DKIM (`echoandaura.com`)/DMARC **PASS**; landed in spam (new sending reputation)                                                                                                                                                                               |
| 2026-10-05 | Worker `echoandaura-relay` deployed (`pnpm relay:deploy`), custom domain `relay.echoandaura.com`, secret `RELAY_SECRET` set; `/health` ok, a connection without a pass refused (401)                                                                                                                                                                                                                                                                                               |
| 2026-10-05 | DNS under Terraform (ADR-062): 11 records imported into `ops/terraform/cloudflare/dns.tf` with no change (plan: 11 imported, 0 changed); then `plan` = No changes. Table corrected: `@` A and `www` CNAME existed since Phase 6; `relay` AAAA and `cf2024-1._domainkey` added                                                                                                                                                                                                      |
| 2026-10-05 | Rules and settings under Terraform (ADR-062): WAF custom rules, rate limit, cache rule, the www→root redirect (found undocumented, now in [Redirect rules](#redirect-rules)), email obfuscation, DNSSEC. Token gained Zone WAF, Cache Rules, Zone Settings, Single Redirect (Edit). 6 imported, 0 changed; plan = No changes                                                                                                                                                       |
| 2026-10-05 | Access under Terraform (ADR-062): apps `Admin`, `Dokploy` and policies `admins`, `developer`, `github deploy` imported (`access.tf`); emails from `.env`, sensitive. Only change: Terraform marking the email lists sensitive, values unchanged. Plan = No changes. Checked: `/admin` and `deploy` (incl. `/api/*`) 302 to the Access login from outside; Admin gate passed in a private window. Token gained Access: Edit (account)                                               |
| 2026-10-08 | D3A production hosting confirmed (ADR-065): owner-applied Pages project, narrow docs-host rate-limit exclusion, Pages domain association and proxied docs CNAME. Owner confirmed No changes after both stages. Protected static upload and live HTTPS/search/links/themes/mobile/headers/404 checks passed on Pages and the custom hostname. First same-repository preview remains pending                                                                                         |
| 2026-10-08 | D3B2 rollout verified at PR #73 merge `7b5bfcc` (ADR-067): Deploy run 37752597485 skipped images; owner-approved Publish docs run 37752597640 succeeded. Public checks confirmed docs source `7b5bfcc`, 200 pages/sitemap, real 404 and healthy web/worker at `89f0ac2`. No Cloudflare resource or credential change; [rollout evidence](DOCS_PUBLICATION.md#application-skip-and-docs-publication-confirmed-on-2026-10-08)                                                        |
| 2026-10-12 | Email Sending daily limit raised from 200 to 2,000 on request; see [Email Sending limit](#email-sending-limit)                                                                                                                                                                                                                                                                                                                                                                     |
| 2026-10-15 | Web Analytics site created by Terraform (ADR-077, `analytics.tf`): `auto_install = false`, 1 added. Token gained Account Settings Edit for that apply only, then back to Read; plan = No changes. Site token in Dokploy; live checks in [Web Analytics](#web-analytics-adr-077) passed                                                                                                                                                                                             |
| 2026-12-10 | R3 of the Ryyvex move (ADR-092), code: `ryyvex.tf` adds the SES DKIM, MAIL FROM and DMARC records, email obfuscation off and DNSSEC for ryyvex.org. Before it, in the dashboard: DNSSEC enabled, `support@` forwarding checked with a test email, ryyvex.org added to the tokens `terraform` and `drift-check`. The apply follows the merge                                                                                                                                        |
| 2026-12-10 | R3 applied: 1 imported, 7 added; plan = No changes. DNSSEC active. Email Sending: Onboard Domain `ryyvex.org` added the `cf-bounce` records; its proposed `_dmarc` `p=reject` did **not** replace ours (checked over DNS). The wizard offers no way to leave that record out                                                                                                                                                                                                       |
| 2026-12-10 | R4 of the Ryyvex move (ADR-092), code: `deploy.ryyvex.org` (proxied, the new server), SSL Full (strict), Always Use HTTPS off, two WAF rules for it, and the Access app `Dokploy` moved to it. New Access app `Dokploy certificate check` (ADR-093). The apply follows the merge                                                                                                                                                                                                   |
| 2026-12-10 | R4 step 8 applied: 6 added, 1 changed; plan = No changes. Bot Fight Mode confirmed off on ryyvex.org. Checked live: the dashboard redirects to the Access sign-in; the certificate path answers 404 over HTTP (no redirect) and 403 over HTTPS; the certificate was issued. Then the email list of the Access policy `developer` changed (1 changed)                                                                                                                               |
| 2026-12-10 | Zero Trust team renamed in the dashboard: `echoandaura.cloudflareaccess.com` → `ryyvex.cloudflareaccess.com`. The Access login page now carries the name Ryyvex, our own header and footer text, and this repo's icon through jsDelivr; R5 moves the icon to ryyvex.org. The owner decided that the developer **and Raj** may sign in to the Dokploy dashboard (ADR-050 said the developer only)                                                                                   |
| 2026-12-10 | The old domain leaves the dead server's IP, code: `echoandaura.com` and `deploy.echoandaura.com` point at `192.0.2.1`, which nobody can own, so the IP's next owner can't serve a fake site on our old name. The apply follows the merge                                                                                                                                                                                                                                           |
| 2026-12-10 | The old domain leaves the dead server's IP, applied: 2 changed. Checked live: `echoandaura.com` gives Cloudflare's error 523, `www` still redirects to it, and `deploy.echoandaura.com` still asks for the Access sign-in                                                                                                                                                                                                                                                          |
| 2026-12-10 | R2 bucket `ryyvex-backups` (private) and its own key, for the new server's Postgres backups                                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-12-11 | R2 bucket `ryyvex-media` (R4, moved up from R5): public at `media.ryyvex.org`, CORS for presigned PUT from `https://ryyvex.org` only. Checked from outside: root and listing 404, unsigned PUT 401, another origin's preflight 403. The new domain gave error 1014 for its first minutes                                                                                                                                                                                           |
| 2026-12-11 | R2 key for `ryyvex-media` created and saved in Bitwarden (`Cloudflare R2 token`). The old keys for `echoandaura-media` and `echoandaura-backups`, which were on the dead server, are deleted. Reported by the owner; the app's first upload will prove the new key                                                                                                                                                                                                                 |
| 2026-12-11 | Turnstile widget `ryyvex forms` (`ryyvex.org`, Managed, no pre-clearance) created, its keys in Bitwarden; the old widget `echoandaura forms` deleted. Reported by the owner; the live forms will prove the keys                                                                                                                                                                                                                                                                    |
| 2026-12-11 | Email Sending: account API token `ryyvex-worker-email` (Email Sending Edit only, from `163.128.216.30` only: the containers have no IPv6; no expiry), saved in Bitwarden; the old token `echoandaura-worker-email` deleted. Reported by the owner; the first email will prove the token                                                                                                                                                                                            |
| 2026-12-11 | R5 of the Ryyvex move (ADR-092), code: ryyvex.org gets its site, `www` and `docs` records, WAF, rate-limit, cache and redirect rules, the Pages project `ryyvex-docs` and a Web Analytics site; the Access app `Admin` moves to `ryyvex.org/admin`; the old domain redirects to the new one. The Worker becomes `ryyvex-relay`. The apply and the relay's deploy follow the merge                                                                                                  |
| 2026-12-11 | R5 applied (9 to add, 3 to change); plan afterwards = No changes. **ryyvex.org is live.** Checked from outside: `/admin` asks for the Access sign-in, `/wp-login.php` 403, `/faq` a cache `HIT`, `www` and the old domain redirect with path and query kept, the beacon is on the home page and not on Find my order                                                                                                                                                               |
| 2026-12-11 | Worker `ryyvex-relay` deployed at `relay.ryyvex.org` with a new `RELAY_SECRET`; `/health` ok. wrangler picked up Terraform's token from `.env` and refused to log in, hence `--env-file=/dev/null` (Gate relay)                                                                                                                                                                                                                                                                    |
| 2026-12-12 | Keys proved live: Turnstile passed on Find my order with no fallback in the log, and the `ryyvex-media` token took a cover upload that `media.ryyvex.org` then served. The drift check, run by hand on `main`: AWS and Cloudflare both clean                                                                                                                                                                                                                                       |
| 2026-12-12 | R6: the old R2 buckets `echoandaura-media` and `echoandaura-backups` (the dead server's 14 nightly dumps, no real data) emptied and deleted, after removing the custom domain still attached. Their keys were already gone (2026-12-11). Reported by the owner                                                                                                                                                                                                                     |

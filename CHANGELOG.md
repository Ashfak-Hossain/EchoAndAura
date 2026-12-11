# Changelog

What changed for the organizer and for buyers, per release, newest first.
Loosely follows [Keep a Changelog](https://keepachangelog.com/). Versions
are [SemVer](https://semver.org/) tags; how to cut one is in
[docs/DEVELOPMENT.md → Releases](docs/DEVELOPMENT.md#releases). Every merge
to `main` deploys, so between releases the merged pull requests are the
detailed history.

## [Unreleased]

## [2.0.0] - 2026-12-12

The site becomes Ryyvex, at a new address and on a new server.

### For buyers

- **BREAKING: the site is now Ryyvex, at ryyvex.org** (formerly Echo & Aura,
  at echoandaura.com). Every page, email, ticket PDF and calendar file uses
  the new name. Tickets come from `tickets@ryyvex.org`, and questions go to
  `support@ryyvex.org`. The old address, echoandaura.com, redirects to
  ryyvex.org. The copy now says the shows are in Dhaka, and the share
  image is a ticket stub.
- A new logo for Ryyvex: a lowercase "r" with an echo of itself and the
  marigold dot, beside the "ryyvex" wordmark. It replaces the Echo & Aura
  logo on the site, the browser tab and app icons, the share image, the
  ticket emails and the ticket PDF. The colours and the rest of the look
  stay the same.
- Visits to the public pages are counted with Cloudflare Web Analytics,
  without cookies. It never runs on the registration form, order or ticket
  pages, or a buyer's account, and the privacy policy says what it records.

### For the organizer

- **BREAKING: the admin area moves with the site**, to ryyvex.org/admin. The
  new server starts with an empty database; there was no data to carry over
  from the old one.
- The off-site backup can now be restored on purpose, as a drill to run
  monthly and before every event. It rebuilds the newest copy in a throwaway
  database on the server and checks it against the live one, orders and
  audit trail included. A backup that would not restore is found before it
  is needed.
- The site comes back by itself after the server restarts.

### The code

- The code stays all rights reserved, as in 1.0.0: the repository is public
  to be read, not reused ([LICENSE](LICENSE)). From 26 October 2026 until
  this change, the unreleased code on `main` was offered under the GNU Affero
  General Public License 3.0. That offer ended for anything published later;
  copies taken in that window keep it.

### Security

Publicly known vulnerabilities fixed since 1.0.0 in what the site's
images ship. Patched on 2026-10-25, in production the same day, unless
noted. None is known to have been used against the site.

- **Next.js** 16.4.0 → 16.4.1: two critical flaws that let anyone run code
  on the server without signing in (GHSA-2464-fhr4-w9xw,
  GHSA-673q-mjm6-r5xr), and a server-action denial of service
  (CVE-2026-94482, GHSA-p3m5-59mp-jv5r). The two critical ones need SVG
  through the image optimizer or `use cache` functions. The site has no
  `use cache`, and the optimizer reads only the site's own storage, whose
  only SVGs are sponsor logos the organizer uploads, cleaned on upload.
- **Node.js** 26.10.0 → 26.12.1, the security release: CVE-2026-106069,
  CVE-2026-105482, CVE-2026-105483, CVE-2026-111497 (high);
  CVE-2026-105481, CVE-2026-106072, CVE-2026-106074 (medium);
  CVE-2026-106070, CVE-2026-106071, CVE-2026-106073 (low).
- **Node.js** 26.12.1 → 26.13.1, the next security release, patched on
  2026-11-15: CVE-2026-123863, CVE-2026-123864, CVE-2026-123865,
  CVE-2026-123866, CVE-2026-123872, CVE-2026-123874, CVE-2026-126051 (high);
  CVE-2026-123828, CVE-2026-123867, CVE-2026-123868, CVE-2026-123871,
  CVE-2026-123875, CVE-2026-123877 (medium); CVE-2026-123829,
  CVE-2026-123862 (low). Most are in Node's HTTP/2 and TLS code; visitors
  reach the site through a proxy, which handles TLS for it.
- **Node.js** 26.13.1 → 26.15.0, the next security release, patched in
  December 2026, again mostly HTTP/2 and TLS: CVE-2026-143941,
  CVE-2026-143942, CVE-2026-143943, CVE-2026-143948 (high);
  CVE-2026-143884, CVE-2026-143936, CVE-2026-143937, CVE-2026-143938,
  CVE-2026-143940, CVE-2026-143946, CVE-2026-143947, CVE-2026-143949,
  CVE-2026-144275, CVE-2026-144276, CVE-2026-144277, CVE-2026-144283
  (medium); CVE-2026-123873 (low).
- **zod** 4.6.5 → 4.6.6: oversized input could exhaust memory during
  validation (CVE-2023-54404, GHSA-mrhx-c7xc-m3w5).
- **nodemailer** 10.0.16 → 10.1.4: three email-address parsing flaws
  (GHSA-85x2-q946-cp5h, GHSA-8c8m-p3m8-cjg8, GHSA-m943-m63m-w62w).
- **sanitize-html** 2.18.0 → 2.18.1: deeply nested HTML could crash the
  sanitizer (CVE-2026-113650, GHSA-c9rx-x947-fp3h). Our settings kept event
  descriptions off that path; a test now holds it.
- Installed in the images but never run by the site, patched all the same:
  **fast-uri** 3.1.8 → 3.1.9, used only by the email-preview tool
  (CVE-2026-110725, CVE-2026-110095, CVE-2026-110306, CVE-2026-110180), and
  **vite** 8.3.0 → 8.3.3 with **launch-editor**, development-server code
  (CVE-2026-112942, CVE-2026-112943, CVE-2026-112944, CVE-2026-112945,
  CVE-2026-112946, CVE-2026-112947).
- Patched in November 2026, also never fed outside input: **glob**
  13.0.6 → 14.0.6 and **minimatch** 10.2.6 → 11.0.8, which come with the
  error-reporting (Sentry) and email libraries and run only at build time
  and in the email-preview tool (CVE-2026-118773, CVE-2026-118764,
  CVE-2026-144291, CVE-2026-137196, CVE-2026-140006).
- Patched in December 2026, and never run by the site either: **engine.io**
  6.6.11 → 6.6.13 (CVE-2026-137200, CVE-2026-144306) and **ws** 8.21 → 8.23.2
  (CVE-2026-140009, GHSA-rx28-c24h-x234, GHSA-w7p6-25gg-jppr), which come
  with the email-preview and error-reporting libraries, and **minimatch**
  11.0.8 → 11.0.12 (CVE-2026-141514).
- **Next.js** 16.4.1 → 16.4.5 in the site and the developer docs, patched
  in November 2026. An SVG check bypass in the image optimizer
  (CVE-2026-119347): the optimizer fetches only from the site's own
  storage, whose only SVGs are sponsor logos the organizer uploads, cleaned
  on upload. Two flaws need features the site doesn't use: cookie exposure
  on Edge-runtime routes (CVE-2026-119346) and response mix-ups when a
  route forwards a fetched response (CVE-2026-119348). So do four cache
  leaks in `use cache` and Cache Components (CVE-2026-119349, CVE-2026-119350,
  CVE-2026-119351, CVE-2026-119790).

## [1.0.0] - 2026-10-14

The first release: everything built before go-live. The reasoning behind
each part is in [docs/decisions/](docs/decisions/README.md) (ADR-001 to
ADR-071).

### For buyers

- Event pages with the line-up, ticket types and prices, shareable on
  Facebook and WhatsApp with a proper preview.
- Registration in under a minute: pick a ticket type and quantity (up to
  10), enter a name, phone and email. Promo codes apply at checkout.
- Seats are held for **20 minutes** on a visible countdown while the buyer
  sends money by bKash and pastes the transaction ID.
- Tickets by email as soon as the payment is approved, with a PDF and a web
  ticket page. The name on each ticket can be changed until registration
  closes, so tickets can be passed on.
- "Find my order" by order reference and phone, and an optional sign-in by email
  link to see every order.
- 12-hour times, Bangla digits accepted in every number field, and pages
  built for a phone on a slow connection.

### For the organizer

- Events with cover images, rich descriptions, a private venue shown only
  to ticket holders, sponsors, and separate ticket types (Early Bird is its
  own type with its own sales window).
- A verification queue: check each transaction ID and amount against the
  bKash statement, then approve or reject with a reason. Approving issues
  and emails the tickets automatically.
- Orders search and CSV export, sales reports, promo codes, complimentary
  tickets, ticket cancellation, and an audit trail on every order that
  answers "who did what, and when".
- Settings for the bKash number, contact details and verification promise,
  changed without a deploy.
- Admin sign-in with a password and an authenticator app, behind
  Cloudflare Access.

### At the door

- A phone scanner for ticket QR codes, opened with a gate pass. It admits in
  under half a second, keeps working without signal, and shares check-ins
  between gates live.
- A pre-doors test on each phone, a searchable list for tickets that won't
  scan, and a printed check-in sheet as the last resort.

### Reliability and security

- Seats can never be oversold, a transaction ID can never be used twice,
  and money is counted in whole paisa, all enforced by the database.
- Production behind Cloudflare: bot checks on public forms, limits on
  orders per phone and per network, load shedding, security headers, and
  an origin that answers Cloudflare only.
- Nightly backups with an off-site copy, hourly during a sale; uptime and
  disk alerts; private error tracking; images scanned for critical
  vulnerabilities before every deploy.

[Unreleased]: https://github.com/Ashfak-Hossain/ryyvex/compare/v2.0.0...HEAD
[2.0.0]: https://github.com/Ashfak-Hossain/ryyvex/releases/tag/v2.0.0
[1.0.0]: https://github.com/Ashfak-Hossain/ryyvex/releases/tag/v1.0.0

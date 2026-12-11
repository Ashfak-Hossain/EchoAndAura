---
id: ADR-091
title: 'All rights reserved again: the repository stays public to be read, not reused'
date: 2026-12-09
status: accepted
area: Code structure and tooling
supersedes: [ADR-087]
extends: [ADR-041]
---

# ADR-091 — All rights reserved again: the repository stays public to be read, not reused

**Context:** ADR-087 put the code under the AGPL-3.0 on 2026-10-26. Its main
reasons were the OpenSSF Best Practices badge, which requires a free
software licence, and Scorecard's License check. The owner no longer wants
the code open source. The copyright holder, Raj Sr (ADR-041, ADR-087),
agreed on 2026-12-09. The product is also being renamed to Ryyvex, so this
is the moment to settle the licence before the name changes everywhere.
No release ever carried the AGPL: v1.0.0 came before ADR-087, and the next
release is v2.0.0.

**Decision:**

- **All rights reserved**, as ADR-041 had it. [LICENSE](../../LICENSE) is a
  short proprietary notice, based on ADR-041's text. The repository is
  public so the code can be read; reading it grants no licence to copy,
  change, deploy or run it.
- **One file instead of two.** The brand terms that TRADEMARKS.md held
  (the name, the mark and wordmark, event content) are now paragraphs in
  LICENSE, and TRADEMARKS.md is deleted. With nothing licensed, no
  separate list of exclusions is needed. The text generated brand files
  say "All rights reserved: see LICENSE" (`BRAND_NOTICE` in
  [src/lib/brand/svg.ts](../../src/lib/brand/svg.ts)).
- **The AGPL window is stated, not hidden.** LICENSE says that versions
  published from 2026-10-26 until this change were offered under the
  AGPL-3.0, and that anyone who took a copy then keeps that licence for
  that copy. A licence can't be withdrawn from people who already
  received it. It can only stop being offered.
- **Manifests and images agree.** Both package.json files say
  `UNLICENSED`, npm's value for "not licensed for use". Both runtime image
  stages copy LICENSE and carry
  `org.opencontainers.image.licenses=LicenseRef-Proprietary`. The images
  stay public, like the repository they are linked to.
- **Outside pull requests stay closed** ([CONTRIBUTING.md](../../CONTRIBUTING.md)).
- **The docs site:** whatever it publishes is under the same terms, for
  developers to learn from, not to reuse.
- **Tests:** [package-manifest.test.ts](../../tests/unit/package-manifest.test.ts)
  checks both manifests, that LICENSE reserves all rights and holds no
  GPL text, that TRADEMARKS.md is gone, that every path LICENSE names
  exists, and both image stages.
  [brand.test.ts](../../tests/unit/brand.test.ts) checks the notice in
  every generated text file.

**Rejected:**

- Keeping the AGPL: the holder and the owner no longer want others to run
  or change the code.
- Making the repository private as well. On the owner's free GitHub plan
  that would stop enforcing the "main is production" ruleset, lose CodeQL
  code scanning and the Scorecard badge, cap Actions minutes, break the
  docs site's links into the source, and need a pull token on the server
  for private images. Reading the code is not the risk; reusing it is,
  and the licence covers that.
- Keeping TRADEMARKS.md beside the new LICENSE: two files saying "not
  licensed" in different words, and one more path for the deploy selector
  and the images to handle.

**Consequences:** The OpenSSF Best Practices badge can no longer pass
(`floss_license` is a MUST), so it leaves the README; the owner deletes the
bestpractices.dev entry or leaves it failing. Scorecard's License check now
scores lower; the rest of Scorecard is unchanged. A root Markdown file is
again never a runtime input, so the deploy selector is back to skipping
every one. New dependencies no longer need an AGPL-compatible licence, but
their own licences must still allow use in a closed product. Copies taken
during the AGPL window, including the `echoandaura-web` and
`echoandaura-worker` images, stay AGPL for whoever has them. Those images
are deleted in the last step of the Ryyvex move.

**Revisit when:** the holder wants to open the code again, outside
contributions are wanted, or the repository has to become private (then
the ruleset needs a paid plan, and the docs site needs its own copies of
the code it shows).

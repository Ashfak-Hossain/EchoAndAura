---
id: ADR-095
title: Docs previews publish without an approval
date: 2026-12-12
status: accepted
area: Infrastructure and deploys
supersedes: []
extends: [ADR-065]
---

# ADR-095 — Docs previews publish without an approval

**Context:** ADR-065 publishes the developer docs with a separate uploader.
Two GitHub environments hold the Pages tokens: `docs-production` for the live
docs, and `docs-preview` for a PR's `pr-N` preview. Both asked the owner to
approve each upload. With one developer, the preview approval was a click on
every docs PR, and while a preview waited, the production upload queued
behind it.

**Decision:** `docs-preview` has no required reviewer (changed by the owner
on 2026-12-12). It still accepts only `main`, so only the trusted uploader on
`main` can use its token. `docs-production` keeps its reviewer.

What still guards a preview: the uploader runs only for a green CI run from
a PR in this repository, never from a fork
([docs-release.mjs](../../.github/scripts/docs-release.mjs)). It checks where
the files came from and that they are static, with `_headers` exactly as on
`main` ([docs-artifact.mjs](../../.github/scripts/docs-artifact.mjs)), and it
checks the PR again just before the upload.

**Rejected:**

- Keeping the approval: one click on every docs PR, for previews that only
  the owner and Dependabot create.
- Dropping the production approval too: that one is a look at the live
  site before it changes.

**Consequences:** The approval was the only time a person looked at a
preview's content before it went public. The uploader checks where the files
came from and what kind they are, not what they say. The PR's own CI run
builds the HTML and scripts, so a compromised package, for example one
arriving in a Dependabot update, could put a phishing or defaced page on a
public `pr-N` address under `pages.dev` as soon as CI passes. Accepted
because that address is a preview, marked `noindex`, on another site than
ryyvex.org (so no cookies there), and can't become production: a PR always
gets its own `pr-N` branch. The preview token can still change any Pages
project in the account (ADR-065), but it is never given to anything the PR
built.

**Revisit when:** someone other than the owner can open branches in this
repository, a compromised dependency reaches a preview, or the uploader
starts running anything from the PR.

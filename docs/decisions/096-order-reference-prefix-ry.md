---
id: ADR-096
title: Order references start with RY- instead of EA-
date: 2026-12-12
status: accepted
area: Payments and orders
supersedes: []
extends: [ADR-012, ADR-092]
---

# ADR-096 — Order references start with RY- instead of EA-

**Context:** Every order has a short reference like `EA-7K3M9Q` (ADR-012).
The buyer types it into bKash's reference field, reads it out on the phone
and pastes it into Find my order. `EA` stood for the old name. The rename to
Ryyvex (ADR-092) kept the prefix and left the change to the owner, because
it touches validation and every reference printed in the docs. The owner
asked for it on 2026-12-12. Production holds no orders: the only test data,
one archived event, was deleted the same day.

**Decision:** References start with `RY-`. The prefix lives in one constant
in [order-reference.ts](../../src/server/lib/order-reference.ts), and the
pattern is built from it. One function, `withOrderReferencePrefix`, turns
what someone typed into the stored form for Find my order, the admin order
search and the check-in search. Before, each had its own copy of the `EA-`
rule. Six characters are always read as the body, so a bare `RY7K3M` stays
`RY-RY7K3M` (R and Y are both in the alphabet).

An `EA-` reference is no longer valid anywhere. Nothing needs to read one:
no order was ever placed with it.

**Rejected:**

- Accepting both prefixes: extra rules in three searches for references
  that don't exist.
- Keeping `EA-`: buyers would see the old name's initials on every bKash
  payment and email.

**Consequences:** The column, its UNIQUE index and the six-character body
are unchanged, so there is no migration. Older ADRs still show `EA-` in
their examples, as they were written. The locale header `x-ea-locale` and
the relay protocol `ea-relay.v1` keep their names: no buyer sees them, and
the relay name is shared with the deployed Worker.

**Revisit when:** the name changes again, or an order exists with a prefix
other than `RY-`.

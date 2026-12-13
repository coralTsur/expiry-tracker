# items-filter
Tier: 3 | Stage: Security PR review round 1 approved, waiting for Gate 3 (owner merges) | Gates: G1 approved 2026-11-20, G2 approved 2026-11-20, G3 pending | Open findings: none (SD-1 and SD-2, both low, accepted by the owner) | Waiting on: owner

This is a one-page summary (D-0064). The full Brief, Design and QA reports are in Git history: `git show e919349:docs/work/items-filter.md`. Decisions are in [the log](../decisions/log.md), and the rules are in [the spec](../spec.md).

## Brief                      (Product)
**Problem:** the "All items" list shows every item ever added, so redeemed and expired items bury the ones that still matter.

**Acceptance criteria, in short:**
- `GET /api/items` takes optional `category` and `activeOnly`. With neither, the result is unchanged. The order stays by `expirationDate`.
- `activeOnly=true` hides redeemed and expired items. An item that expires today stays.
- An invalid value returns 400 with a fixed message, without `fieldErrors` and without echoing the value.
- The screen has category tabs, a checkbox and a "no matching items" text. Targets are at least 44 px on a phone.
- The filter resets on every arrival at the screen. Actions on the screen keep it.

**Out of scope:** filtering "expiring soon", free-text search, multiple categories, pagination, saving the filter.

## Design                     (Architect)
- The server builds one query for all combinations (`ItemSpecifications`).
- "Redeemed or expired" is defined once per side: `ItemSpecifications` and `isRedeemedOrExpired` in `itemStatus.js`. Change both together.
- The filter is plain state in `AllItemsPage`, so leaving the screen resets it.
- No schema change and no new dependency.

## Security design review     (Security, one subsection per round)
Round 1: **approved**. Two low findings, both accepted by the owner:
- SD-1: a malformed percent-encoded value was not verified (D-0036). The real server later returned 400 (D-0053).
- SD-2: the 400 handler returns the exception message, so every thrower must pass a constant (D-0037).

## Test plan                  (QA)
- Round 2: **verified**. Reported: backend 222 of 222 (acceptance 52), frontend 84 of 84 (acceptance 30), lint clean.
- The phone layout (44 px targets) was measured manually and marked done by the owner (D-0054).
- Accepted without a test (D-0056): a filter change restarts the success-message timer, and a row redeemed during a running reload can be dropped from the screen.

## Security PR review         (Security, one subsection per round, each finding with severity and status)
Round 1, commit `e919349` (D-0062): **approved**, no findings.
- Checked: injection, server-side validation, error messages, CORS, React risks, secrets, dependencies, drift from the design.
- Not verified by the reviewer: it ran no tests and did not see the CI results.
- For later: there is no login (version 1). When users are added, filtering by owner must always apply.

## Retrospective and interview card
Skipped for this feature by the owner (D-0063).

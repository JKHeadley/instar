# Side-Effects Review — graph peer tests reconcile until committed

**Version / slug:** `graph-tests-reconcile-until-committed`
**Date:** `2026-12-08`
**Author:** `Echo (Small Failures, helper graphrec)`
**Second-pass reviewer:** Scaling the Test Line, CONCUR (67457196)

## Summary of the change

Graph tests drove two peers over real loopback HTTP, ran `reconcilePending()` once (or relied on the write path alone) and asserted the change was `committed`. On a loaded machine the change still read `recorded-local` with sync `unavailable` after that one pass, so the tests went red and blocked shared full runs. A small helper, `reconcileUntil`, reads the change, returns as soon as it is in the target state, and otherwise reconciles every peer again until a deadline taken from the calling test's own timeout. The affected call sites in the planned-transition helper, graph-default-peers and graph-default-nonmember-paired now use it. Tests only; no product code.

## Decision-point inventory

None in product code. The tests' pass/fail boundary moves from "committed after one pass" to "committed within the deadline".

## 1. Over-block

None: nothing blocks.

## 2. Under-block

A regression that makes commits need several reconcile passes, but still finish within the deadline, no longer fails these tests. The tests' purpose is that the change commits across peers, not how many passes it takes; a change that never commits still fails, with its last state. Negative checks that expect `recorded-local` after a pass (nonmember-paired, the outsider-holds case) are unchanged.

## 3. Level-of-abstraction fit

One shared helper in tests/helpers, used by every site of the same pattern, rather than per-test retries.

## 4. Signal vs authority compliance

Not applicable: no authority is involved.

## 4b. Judgment-point check

No judgment point.

## 5. Interactions

Each poll issues a GET on the change-status route and a reconcile per peer; both were already used by these tests. Writes that previously asserted `committed` from the POST response now accept 200 or 202 and read the status route until committed, taking the effort reference from the committed status body (the same reference, as the pre-profile test already asserts).

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable: test code only.

## 8. Rollback cost

Revert the PR. No state or format to undo.

## Second-pass review

**Reviewer:** Scaling the Test Line (a peer session, not the author's subagent). CONCUR, message 67457196, 8 Dec, harm-only, one round. M5 screen GREEN on this tree.

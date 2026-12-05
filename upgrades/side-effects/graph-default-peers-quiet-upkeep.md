# Side-effects review: graph-default-peers keeps background upkeep from racing the test

**Version / slug:** `graph-default-peers-quiet-upkeep`
**Date:** `2026-12-05`
**Author:** `echo (Small Failures, Big Delays)`
**Tier:** `1`
**Second-pass reviewer:** `not required (test-only change, no decision point)`
**Change class:** `Change class: no-behaviour-change — tests`

## Summary of the change

`tests/integration/graph-default-peers.test.ts` only. Two measures:
1. `settled(host, follower)` waits for both managers' one-at-a-time lanes to go idle before the test sets frontier evidence by hand, so no sync started by an earlier step (a pin or peer message starts one) is still in flight.
2. `withoutBackgroundUpkeep()` holds a cleared timer handle on each `ConversationGraphDefault` the file creates (the fixture's two, plus the `reopened` and `restored` managers), so `start()` returns early and the 10-second upkeep (`distribute` + `compose` -> `synchronizeFrontiers`) never starts a new sync mid-test. `close()` clears the handle as before.

**Cause, proven on the Mac Mini 5 Dec 00:07:** a frontier sync already in flight (it has called `beginProbe` and waits on the peer's `frontier` answer) when the test calls `beginProbe` by hand. The hand probe replaces the in-flight challenge; the in-flight answer then fails its proof check, `synchronizeFrontiers` records the peer with `noteUnverifiedPeer('response-unverified')`, and `assertNoForeignNegativeEvidence` reports that refusal latch before the negative debt the test checks for. A proof copy of the unfixed test that holds one sync at its peer call across the hand probe fails exactly like main 22fa3f3f: `expected 'graph-peer-frontier-negative-debt' but got 'graph-peer-frontier-reachable-unverif…'`. A forced sync after the hand probe (no overlap) did not fail, which ruled out the simpler explanation. The test was seen failing 27, 28, 29 Nov (auto-quarantined 29 Nov) and on main 22fa3f3f, 4 Dec (run 35bd783a).

## Decision-point inventory

None. No product code changes.

## 1. Over-block

No issue identified: no runtime check is added.

## 2. Under-block

The fix removes the overlap from this test only. The same overlap can happen in production: the member-loss planning check calls `synchronizeFrontiers` outside the one-at-a-time lane, so it can run beside an upkeep sync, and the later `beginProbe` replaces the earlier one's challenge, writing a false, durable reachable-unverified row that then refuses planning. That is a product defect outside this test-only change; it goes to the conversation-graph owner through the Chief of Staff on 5 Dec with this proof as evidence.

## 3. Level-of-abstraction fit

Right layer: the test drives every step by hand, so a background timer is outside what it means to test. A product-level switch to disable upkeep was considered and rejected: it would add a production setting only tests use.

## 4. Signal vs authority compliance

Not applicable: no signal or authority changes.

## 5. Interactions

No test in this file waits on background upkeep (no `waitFor`, sleeps or fake timers); every reconciliation is called explicitly. Other files are untouched.

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable: test-only. The two-machine fixture is unchanged apart from the timer.

## 8. Rollback cost

Revert the commit; no state or migration.

## Evidence

Mac Mini, transfer heads on main 9c2951f0 (no graph file differs from e4f6de08):
- Proof (unfixed test, one sync held in flight across the hand probe): fails, `got 'graph-peer-frontier-reachable-unverif…'` (head 8484a53e).
- Fixed file with both measures: 12/12 passed twice (8484a53e). The earlier quiet-upkeep-only version also passed 12/12 twice (46b88e92).
- Control: a sync forced after the hand probe, no overlap: unfixed test passes 12/12 (bb0e32ce).

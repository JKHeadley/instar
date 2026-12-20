# Side-Effects Review — the liveness recheck follows the test multiplier

**Version / slug:** `presence-recheck-follows-test-clock`
**Date:** 2026-12-20
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: the presence watcher's recheck of a dead session waits five real seconds in tests although every tier mark beside it follows the test multiplier — surface: the recheck follows the same multiplier, and stays exactly five seconds when none is set
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: one constant in one source file, undone by a revert.

When the watcher reads a session as not alive, it waits and reads again before it acts. That wait was written as 5,000 ms in two places. The tier marks beside it are shortened by `__dev_timerMultiplier` in tests; the wait was not, so every test with a dead session waited it out in full.

Both places now use one constant of 5,000 ms times that multiplier. Only tests set the multiplier, so nothing changes in production.

**Evidence:** The class was run with a fake clock before and after the change. With no multiplier, both read the dead session at 20 s and again at 25 s. With the multiplier the tests use, the new code reads again after 50 ms; the old code waited the full 5 s.

**Not run yet:** the test files with this change. **Not measured:** the time saved. The end-to-end file took 42 s on the M5 on 18 December.

## Decision-point inventory

None added or changed. The recheck still comes before every negative decision.

## 1. Over-block

None.

## 2. Under-block

**A shorter wait in production** would let a brief false reading count as a dead session. The production value is held by a new unit test: the second reading comes exactly 5 s after the first, and not a moment earlier.

## 3. Level-of-abstraction fit

The multiplier is read in the constructor, where the four tier marks already use it.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

- **The stall assessment** (tier 3) had the same wait in its own place and now uses the same value. The unit test covers the first place; no test reaches the second one by itself.
- **The three end-to-end cases** keep every assertion and every limit. They now wait 50 ms at the recheck.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design, as before: each machine watches the sessions it runs.

## Self-action

unbounded-self-action: none; no new controller, loop or timer.

## 8. Rollback cost

Revert the commit. No setting or stored data changes.

## Seen before

- **Searched:** the history of PresenceProxy.ts and of its end-to-end tests, and every place that sets `__dev_timerMultiplier`
- **Found:** 2026-12-11, #4603, which moved the three tests that wait out this recheck to a file of their own and said the recheck does not follow the multiplier
- **Differs:** that change moved the wait to another part of the run; this one removes it from the tests

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.

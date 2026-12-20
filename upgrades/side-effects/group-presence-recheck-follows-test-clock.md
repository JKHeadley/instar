# Side-Effects Review — Group: the liveness recheck follows the test multiplier

**Version / slug:** `group-presence-recheck-follows-test-clock`

**Change class:** correction — corrects: observed: the presence watcher's recheck of a dead session waits five real seconds in tests although every tier mark beside it follows the test multiplier — surface: the recheck follows the same multiplier, and stays exactly five seconds when none is set

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| src/monitoring/PresenceProxy.ts, its liveness end-to-end tests and one new unit test | presence-recheck-follows-test-clock.md | through Turns; receipt named in the description |

## Decision points
- **Base:** main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; no new controller, loop or timer.

## Signal vs authority
No authority added.

## Multi-machine posture
Machine-local by design, as before.

## Rollback cost
Revert the commit. No setting or stored data changes.

## Seen before

- **Searched:** the history of PresenceProxy.ts and of its end-to-end tests, and every place that sets `__dev_timerMultiplier`
- **Found:** 2026-12-11, #4603, which moved the three tests that wait out this recheck to a file of their own and said the recheck does not follow the multiplier
- **Differs:** that change moved the wait to another part of the run; this one removes it from the tests

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.

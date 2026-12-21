# Side-Effects Review — The store worker's recovery test sets its own clock

**Version / slug:** `group-store-worker-test-clock`

**Change class:** correction — corrects: observed: tests/unit/telegram-origin/store-worker-recovery.test.ts failed four times in full runs from 2026-12-17 to 2026-12-20, in four different cases, and passed when run again; its limits of 1 to 5 real seconds also covered the healthy work of a real worker thread — surface: the clock and the waits of that one test file

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/unit/telegram-origin/store-worker-recovery.test.ts | this record | one screen of this commit; receipt named in the description |

## Cause

The cases give the store short limits, 1 second for a caller and 1.5 seconds for a silent worker, and wait at most 5 seconds for a recovery. The worker is a real thread that starts, opens a database and commits to disk. On a starved machine a healthy start or answer takes longer than that. The store then acts as designed, or the 5 seconds end, and the case reports a fault that is not there.

Reproduced on main 0d02d230 with only the test's own process at background priority: 9 of 36 runs of the three cases with a kept failure text failed, two of them with their recorded texts. A second starved run on a quieter machine passed throughout, so the machine's state decides.

A test worker with 2.5 seconds added to every start and every request gives a steady answer: the old file fails 8 of its 11 cases, the new file passes all 11.

## Decision points

- **Where to fix it:** in the test. `OriginStore.ts` does not change, and none of its limits do.
- **How:** the store's timers run on a clock that only the case moves, so a limit ends when the case says so. Waits for the worker's real work are real: a polled state gets up to 90 seconds, and a direct wait for an answer ends with the test runner's own limit.
- **Not the disk sync:** copies with the lighter sync setting failed too. The file keeps the full setting, as the review of #4843 asked.
- **Queue case:** three operations, not five. The clock moves 0.7 of the stall limit after each of two answers, so the third has waited 1.4 limits.
- **What still fails:** eight copies of the store, each with one rule broken, were run against the new file. Seven fail it: a caller deadline that condemns the worker, a stall clock per request, a budget restored by one answer, no restart cap, no stall watch, a report for every failure, and a restart that never comes. The eighth, a missing check for a store that is closing, passes both the old file and the new one.

## Self-action
unbounded-self-action: none; no controller, loop or timer in the product, and no source file changes.

## Signal vs authority
No authority added. One test file only.

## Multi-machine posture
Not a verifier change. The test runs on whichever machine runs the suite.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** the history of the test file and the test line's record of unreliable tests
- **Found:** #3482 (2026-11-19) gave its limits and waits more room; #4585 (2026-12-11) only marked its fixed waits; #4843 (2026-12-20) lightened the disk sync for other tests and left this file on the full setting
- **Differs:** no earlier change moved the limits themselves; this one takes the store's limits off real time

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-21: concurs. The first case passes the caller's limit before the answer can be handled and still proves the committed row and the continued service. In the queue case three operations are enough to tell a per-request stall clock from the real one. It asked to record how each wait is bounded and that the eighth broken copy is not caught; both are above.

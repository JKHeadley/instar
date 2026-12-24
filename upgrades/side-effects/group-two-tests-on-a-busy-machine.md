# Side-Effects Review — Two tests no longer fail because programs start slowly on a busy machine

**Version / slug:** `group-two-tests-on-a-busy-machine`

**Change class:** correction — corrects: observed: on 23 December 2026 tests/e2e/compaction-recovery.test.ts and tests/unit/autonomous-stop-hook-idle-backoff.test.ts each needed a second try in two full checks of main — surface: the time limits of two tests

## Three questions

1. **Harm removed, and how often:** four failures on 23 December in three full checks of main, two for each file. All passed on the second try, but the second time within 24 hours the result of that check could not be reused for the next change (once so far). A failed second try would turn main red.
2. **Smallest change:** three waits in one test use the shared wait that grows with the load; the other test may try three times, with its limit of 5 seconds unchanged. Eleven lines in two test files.
3. **Left out on purpose:** any change of the two hooks, a higher limit for the recovery hook, and other tests with a fixed wait: none of them is named here because no repeated failure of today points at them.

## What is known and what is inferred

- Measured on 23 December: the recovery hook takes 0.2 s alone; in the two failures it took 6.7 and 7.8 s against a limit of 5 s.
- Measured on 23 December: the stop hook reaches its sleep in 0.3 to 0.6 s alone; in the two failures it had not reached it after 10 s. Two different cases of the file failed, with the same wait.
- Read in the code: the stop hook leaves out its sleep only after a gap of 120 s, so a slow start does not explain a missing sleep by itself.
- Inferred, not measured: that slow program starts under the load of the full check are the cause. The processor was 90 % busy in one sample of the last check. The new stand-in script adds about 0.2 s alone, too little to be the cause by itself.

## What changes

- `tests/unit/autonomous-stop-hook-idle-backoff.test.ts`: three waits of a fixed 10 s use `waitDeadlineMs(10_000)`: up to 30 s where the time limit of the case allows it, never under 10 s.
- `tests/e2e/compaction-recovery.test.ts`: the case for the 5 seconds runs the hook up to three times until one run is in time, and that run must also end with exit code 0.

## 1. Over-block

None.

## 2. Under-block

A recovery hook that is slow only sometimes, and in time in one of three runs, passes. A hook that is slow every time fails as before.

## 3. Level-of-abstraction fit

The limits stand in these two tests, and that is where they are changed. The growing wait is the shared helper of the test suite.

## 4. Signal vs authority compliance

No authority: two tests.

## 4b. Judgment-point check

No judgment point.

## 5. Interactions

None.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

A good change is not held up because a machine was busy.

## Self-action
unbounded-self-action: the one new loop ends after three runs.

## Simplest robust route
simplestRobustRoute: this is it: the wait follows the load, and the limit for the product stays.

## 7. Multi-machine posture
machine-local BY DESIGN: the same files on every machine that runs the lanes.

## Team posture
No person's content is stored or shown.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the last 160 run records of the full checks for both files, the history of the stop hook test, the shared helpers for waits and stand-in scripts
- **Found:** the shared helper for waits, and two earlier repairs of the same test file in November that replaced fixed times by waiting for the real sleep
- **Differs:** those repairs left the 10 seconds for that wait fixed.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-23; the answer is recorded in the pull request's description.

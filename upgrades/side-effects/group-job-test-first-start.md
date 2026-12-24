# Side-Effects Review — The job-mode test no longer depends on how fast a new script starts

**Version / slug:** `group-job-test-first-start`

**Change class:** correction — corrects: observed: tests/e2e/job-mode-instructions-lifecycle.test.ts failed four times on 22 and 23 December 2026, twice in red full runs (pull requests 5014 and 5027) — surface: the preparation of one test

## Three questions

1. **Harm removed, and how often:** four failures on 22 and 23 December. Two were in red full runs: pull request 5014 and 5027, about 20 minutes each on the faster test machine; each also had one other red file.
2. **Smallest change:** the test starts its stand-in program once before it begins. Three lines and one import in one test file.
3. **Left out on purpose:** no longer time limit and no change of the product, whose 2 seconds are deliberate. An earlier change today (pull request 5024) raised this test's own limit from 60 to 120 seconds; that did not touch the cause. It stays, because the two waits inside may stretch to 60 and 90 seconds under load: at 60 the test would end before a wait can say what is missing.

## What is known and what is inferred

- Read in the code: before a job starts in job mode, the scheduler asks the program for its version and waits 2 seconds (src/core/cliVersionReader.ts). Without an answer the job starts with full instructions, by design. The line this test waits for is only written in job mode, so it never comes, however long the test waits.
- Read in the code: the stand-in is a new file, and that question is its first start. macOS scans a new file at its first start, one after another for the whole machine; twelve at once waited up to 2.1 seconds (measured 23 December).
- Reproduced: with a first start of 3 seconds the old text never writes the line; with the one start before the test, both cases pass.
- Inferred, not measured: that this is what happened in the four failures, those on the faster test machine among them. In the last one the test failed after the full 60 seconds of its first wait. How long the version question took was not recorded.

## What changes

- `tests/e2e/job-mode-instructions-lifecycle.test.ts`: the stand-in program is started once with `--version` in the preparation.

## 1. Over-block

None.

## 2. Under-block

None known. Every expectation is unchanged. A stand-in that cannot start at all now fails in the preparation, with its own message.

## 3. Level-of-abstraction fit

The new file is made by this test, and that is where it is started once.

## 4. Signal vs authority compliance

No authority: one test.

## 4b. Judgment-point check

No judgment point.

## 5. Interactions

None.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

A good change is not refused because a machine was busy.

## Self-action
unbounded-self-action: no new loop, timer or retry.

## Simplest robust route
simplestRobustRoute: this is it: the wait is taken out of the measured time, not given more time.

## 7. Multi-machine posture
machine-local BY DESIGN: the same file on every machine that runs the lane.

## Team posture
No person's content is stored or shown.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the run records since 12 December 2026 for this file, the other tests that use the same stand-in, the version reader and its test switch, the helper of pull request 5018
- **Found:** a switch that gives the version question five times as long (used by job-launch-lifecycle), and a helper that links new scripts to one common file
- **Differs:** the switch gives more time and leaves the cause. The helper's common file is itself new in every run, so the first test to use it can still wait.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-23; the answer is recorded in the pull request's description.

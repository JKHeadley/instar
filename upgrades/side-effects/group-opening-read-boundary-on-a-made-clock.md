# Side-Effects Review — The deadline boundary of the opening read runs on a made clock

**Version / slug:** `group-opening-read-boundary-on-a-made-clock`

**Change class:** no-behaviour-change — one test file, no product code

## Three questions

1. **Harm removed, and how often:** on 24 December 2026 a full run of a change that does not touch this program was red for this one case and was lost.
2. **Smallest change:** the case calls the rule itself with a made clock instead of starting the program and waiting real seconds.
3. **Left out on purpose:** the case with a deadline of 1 second keeps its 5 real seconds: it used 2.2 of them in the red run. The program is not touched.

## What is known and what is inferred

- Known: the case gave the program 8 seconds, and the program waits 5 of them. 3 were left for its start and the first read.
- Known: in the red run the case ended after 3.3 seconds with one read, so the program did not start the wait. That is what the rule asks for.
- Known: with a first read that is 3.2 seconds late the old case gives exactly this failure.
- Known: the new case fails on three broken programs (no limit, no wait, a longer wait).

## What changes

- `tests/integration/safe-merge-opening-read-retry.test.ts`: the third case runs on a made clock. The other two still start the real program, once with a real wait and once with a real deadline.

## 1. Over-block

None. Nothing is blocked.

## 2. Under-block

None.

## 3. Level-of-abstraction fit

In the test. The rule already takes its clock and its wait from outside.

## 4. Signal vs authority compliance

No authority: tests only.

## 4b. Judgment-point check

No judgment.

## 5. Interactions

None.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

Nothing a person sees.

## Self-action
none.

## Simplest robust route
simplestRobustRoute: Required outcome: the case gives the same answer however busy the machine is. A longer deadline was left out: it only moves the point where a busy machine breaks the case. Guard: the case itself, tried on three broken programs.

## 7. Multi-machine posture
machine-local BY DESIGN: Tests only.

## Team posture
Who may see or act stays as it is: only test files change, no list, page or right is touched.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the tests of the same rule and earlier failures of this file
- **Found:** a unit test with a made clock for the other sides of the rule
- **Differs:** the boundary between the first and the second wait was only checked here, with real seconds.

## Constitution check

24 December 2026, 21:37 PT: one run, completed, 112 standards, one point: the place for the result of this check still held a placeholder. Answer: it is filled with this result; the change is the same.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). 2026-12-24.

# Side-Effects Review — One test no longer depends on GitHub's attempt number

**Version / slug:** `group-release-skip-run-attempt`

**Change class:** correction — corrects: observed: on 23 December 2026 tests/unit/release-skip-superseded.test.ts line 157 was red in all 19 finished GitHub checks of main counted that day — surface: one unit test

## Three questions

1. **Harm removed, and how often:** red in all 19 finished GitHub checks of main counted on 23 December 2026 since 02:00, on both Node versions. GitHub's check of main is never green and hides new faults. Our own test line lost no run to it.
2. **Smallest change:** the test sets `GITHUB_RUN_ATTEMPT` itself and expects that number at the end of the name. Five changed lines in one test file, taken over unchanged from #4955 by Dawn; #4891 does the same.
3. **Left out on purpose:** the workflow, which is right; the other settings the test takes from the machine, because no failure points at them.

## What changes

- `tests/unit/release-skip-superseded.test.ts`: `exercise()` sets the attempt to 3; the case for a manual run expects `instar-desktop-host-candidate-3`.

## Evidence

Run on 23 December 2026 with `GITHUB_RUN_ATTEMPT=1`, as on GitHub:

- the old file fails 1 of 13: expected `instar-desktop-host-candidate-1` to be `instar-desktop-host-candidate-`, the message seen on GitHub;
- the new file passes 13 of 13.

## 1. Over-block

None.

## 2. Under-block

None new. The test now also fails when the number does not reach the name.

## 3. Level-of-abstraction fit

The test took a value from the machine, so the test is where it is set.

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

A red check on GitHub means something again.

## Self-action
unbounded-self-action: no loop, timer or retry.

## Simplest robust route
simplestRobustRoute: this is it: the test sets the one value it checks.

## 7. Multi-machine posture
machine-local BY DESIGN: the same file on every machine that runs the lanes.

## Team posture
No person's content is stored or shown.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the history of this test file and the open changes that touch it
- **Found:** two open proposals of 21 and 22 December 2026 with the same repair, #4891 and #4955 by Dawn; neither has landed
- **Differs:** the same test change as #4955, with the records our line needs. Its author asked on 23 December 2026 for this route.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Its answer is recorded in the pull request's description.

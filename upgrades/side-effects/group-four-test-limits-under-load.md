# Side-Effects Review — Four more fixed test limits give a started program more time on a busy machine

**Version / slug:** `group-four-test-limits-under-load`

**Change class:** no-behaviour-change — tests only: a fixed time limit in four places of the tests becomes the shared one that stretches under load

## Three questions

1. **Harm removed, and how often:** six test files in five days. compaction-harness missed on 24 December 2026 at 00:27 PT and again at 01:09 and 01:12, the last time alone as well, which turned the check of main (55aca943) red. launchd-crash-loop-prevention missed in the same check. pre-push-direct missed once on 20 December. In the repeat of that check, at about 02:00, dangerous-command-guard-anchor-init and -anchor-template needed a second try.
2. **Smallest change:** the limits in four places go through the helper that other tests already use (waitDeadlineMs). It stretches a limit up to three times and never shortens it.
3. **Left out on purpose:** the other test files that start a program with a fixed limit (127 were looked at), where no miss of this kind was counted in the last week; five unit files that failed in the same red check, because their messages were not kept and the cause is not proven; and the hook scripts, which are not at fault.

## What is known and what is inferred

- Known: every failing case of compaction-harness ended between 10.1 and 11.3 seconds without an exit code, which is its limit of 10 seconds.
- Known: in launchd-crash-loop-prevention the crash file had 26 lines, 25 old ones and one new. The script had written its line and was stopped before it trimmed the file. That case left a broken test program behind, and three more cases failed on it.
- Known: dangerous-command-guard-anchor-init ended without an exit code; its limit is 20 seconds. For -anchor-template, which uses the same line, only the second try is recorded.
- Inferred: pre-push-direct ended without an exit code under its limit of 20 seconds; no longer message was kept.
- Not known: which command inside the hook was slow.

## What changes

- `tests/e2e/compaction-harness.ts` and line 110 of its test: the limit of 10 seconds and the matching comparison.
- `tests/e2e/launchd-crash-loop-prevention.test.ts`: eighteen limits of 5 seconds, all of the same form.
- `tests/unit/scripts/pre-push-direct.test.ts`: one limit of 20 seconds.
- `tests/helpers/dangerousCommandGuardAnchorCases.ts`: one limit of 20 seconds, used by three test files.

## 1. Over-block

None. Nothing is refused.

## 2. Under-block

A program that needs more than three times its limit still fails the test, as it should.

## 3. Level-of-abstraction fit

The helper is the one place that knows how busy the machine is.

## 4. Signal vs authority compliance

No authority: test files only.

## 4b. Judgment-point check

No judgment.

## 5. Interactions

`compaction-recovery.test.ts` uses the same harness and gets the longer limit too; its own comparisons stay.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

Nothing a person sees.

## Self-action
unbounded-self-action: no loop, timer or retry.

## Simplest robust route
simplestRobustRoute: this is it: a helper that exists, in the files that failed.

## 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine.

## Team posture
No person's content is involved.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** all test files that start a program and hold a fixed limit of up to 30 seconds (127), against every failure in the run logs of the last seven days on one machine
- **Found:** the correction of 24 December for four other files of this kind
- **Differs:** it covered the four files that had failed by then; these are the rest with a counted and explained miss.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.

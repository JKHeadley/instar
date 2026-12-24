# Side-Effects Review — Four more tests stretch their time limit when the machine is busy

**Version / slug:** `group-four-more-tests-stretch-their-limit`

**Change class:** no-behaviour-change — tests only: a fixed time limit in four test files becomes the shared one that stretches under load

## Three questions

1. **Harm removed, and how often:** five failures on 23 December 2026 in two checks of main, all in tests that give a started program a fixed time. One of them failed twice in a row, turned the check of main red and cost a second full check. The programs were not wrong, only late.
2. **Smallest change:** the limit in four lines goes through the helper that other tests already use (waitDeadlineMs). It stretches a limit up to three times and never shortens it.
3. **Left out on purpose:** the other fixed limits in the tests, which cost nothing in the last week; and the lock helper that failed in the same check, whose limit is in the product and which happened once.

## What is known and what is inferred

- Counted: sql-command-context-update-lifecycle three failures (one at 19:40, two in the red check), npm-publish-hold-hint, slack-reply-no-temp-files and load-assess-script one each, all on 23 December 2026.
- Measured: alone, the first file passes in 3.5 to 6.8 seconds as a whole. In the red check its first call alone took more than 10 seconds, with a processor load of 64 to 104 on 16 cores.
- Not known: whether part of the time is the check macOS makes when a program starts. The change helps in both cases.

## What changes

- `tests/e2e/sql-command-context-update-lifecycle.test.ts`: 10 seconds, stretched to 30 in a full run.
- `tests/unit/npm-publish-hold-hint.test.ts`: 5 seconds, stretched to 15.
- `tests/unit/slack-reply-no-temp-files.test.ts`: 15 seconds, stretched to 45.
- `tests/unit/load-assess-script.test.ts`: 20 seconds, stretched to 60.

## 1. Over-block

None. Nothing is refused.

## 2. Under-block

A program that really hangs is noticed up to 40 seconds later than before. The case still fails.

## 3. Level-of-abstraction fit

The helper is the shared place for this; seven test files moved to it on 22 December 2026.

## 4. Signal vs authority compliance

No authority: test files only.

## 4b. Judgment-point check

No judgment.

## 5. Interactions

None with other tests.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

Nothing a person sees.

## Self-action
unbounded-self-action: no loop, timer or retry.

## Simplest robust route
simplestRobustRoute: this is it: the sweep of 22 December missed these four.

## 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine.

## Team posture
No person's content is stored or shown.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the logs of ten days for programs ended by a time limit, the sibling tests, and the open pull requests
- **Found:** the same repair in seven other test files (pull request 4982)
- **Differs:** these four were not in it.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-23; the answer is recorded in the pull request's description.

# Side-Effects Review — The test of the browser script no longer fails when a program starts slowly

**Version / slug:** `group-browser-script-test-allows-a-slow-start`

**Change class:** no-behaviour-change — one test file, no product code

## Three questions

1. **Harm removed, and how often:** a full run was red on 25 December 2026, 06:34 PT, on one case out of 94,818, over a change that touches neither the test nor the script it tests. It cost that change a full run of 9 minutes and its place in the line. First red of this file in the records of the line.
2. **Smallest change:** the test lifts three limits, from 3 to 30 seconds, in the text of the script that it runs, and its own limits to match. One test file.
3. **Left out on purpose:** the limits in the script itself: 3 seconds are right there, because an error message must not wait half a minute for an extra remark. Also left out: running the fake program in another way. It would cover only one of the three starts, and the record does not say which one was slow.

## What is known and what is inferred

- Known: the failed case is the last block of the file; it expected the words `console locked` and got only the error line.
- Known: the script starts three programs one after another, gives each 3 seconds, and leaves the remark out when one of them takes longer.
- Known: the whole file took 4,183 ms in the failed run, which fits one expired limit of 3 seconds and about one second of work.
- Known: the failure was called up on purpose. With one start held up for 4 seconds the old test fails with the same text, and the new one passes.
- Known: with a wrong working folder or a wrong pipe the new test still fails, so it proves the same as before.
- Inferred: the slow start was that of the fake program, which the test writes a moment earlier and which macOS checks before its first start.

## What changes

- `tests/unit/chrome-js-failure.test.ts`: the test replaces the three limits in the text it runs and checks that there were exactly three; the time limits of the test itself go from 5 to 30 seconds, and that of the case to 60.
- What the case expects stays word for word.

## 1. Over-block

A script with more or fewer than three such limits makes the test fail; that is wanted, so that somebody looks.

## 2. Under-block

A start that takes longer than 30 seconds still makes the test fail.

## 3. Level-of-abstraction fit

In the test, because only there a slow machine is mistaken for a fault.

## 4. Signal vs authority compliance

No authority: a test only.

## 4b. Judgment-point check

No judgment.

## 5. Interactions

None. On a quiet machine the test takes the same time as before, because a limit costs nothing when it is not reached.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

Nothing a person sees.

## Self-action
none.

## Simplest robust route
simplestRobustRoute: Required outcome: a slow start does not make this test red, and a real fault still does. Lifting the limits in the script was the wider way and is out, because there they protect a person from waiting. Failure prevented: a full run lost over a change that has nothing to do with it. Guard: the test still fails with a wrong folder or a wrong pipe, both tried.

## 7. Multi-machine posture
machine-local BY DESIGN: A test only. It runs inside one process on the machine that runs the tests and removes its folder at the end, so there is nothing to share.

## Team posture
Who may see or act stays as it is: only a test file changes, no list, page or right is touched.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the records of the line for earlier failures of this file, its history on main, and every script with a limit of this form
- **Found:** no earlier failure; the three limits stand in this one script only
- **Differs:** nothing is replaced.

## Constitution check

25 December 2026, 06:37 PT: one run on this text, completed, 112 standards, one point: the new limits of 30 and 60 seconds are fixed numbers, and three starts of 25 seconds each would pass the inner limits and fail the outer one. Answer: right. The numbers are the patience of a test and not a rule of the program. 30 seconds are ten times what the script allows; three starts of 25 seconds would be a fault of the machine that somebody should read. After the run only this paragraph and the numbers of the test runs were changed.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Verdict: PASS on 2026-12-25. Read the whole change. A run outside the test with a python start slowed to 3.4 seconds gave the text of the red run, at the first and at the last start; with 30 seconds the same start passed.

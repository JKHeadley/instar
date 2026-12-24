# Side-Effects Review — Two tests no longer fail on the length of the release texts and on a slow start

**Version / slug:** `group-dead-pane-test-start`

**Change class:** correction — corrects: observed: tests/unit/dead-job-pane-cleanup.test.ts needed a second try in three checks of main on 21 and 23 December 2026, and tests/e2e/migrate-defers-child-process.test.ts fails in every full run since release 1.3.2413 — surface: how two tests start their programs

## Three questions

1. **Harm removed, and how often:** release texts: every full run since release 1.3.2413 goes red on this test, on every change and on main; a second try does not help. Seen once, in the full run of pull request 5027 on 23 December.
   - ended windows: three checks of main in three days (21 December 02:18 and 12:32, 23 December 18:19) needed a second try for this file. None turned red. One more first failure within 24 hours makes a check of main worthless as a base, about 45 minutes.
2. **Smallest change:** release texts: one limit of 64 MiB for the output the test reads, the one the product uses itself. Ended windows: the test writes its small tmux script through the shared helper that landed today, and opens a window with one tmux command instead of three steps. 
3. **Left out on purpose:** no longer time limit, no product change. The other tests that write a tmux script of their own are left as they are: they have no such failures on record.

## What is known and what is inferred

- Release texts, counted: 197 files, 1.0 million bytes after version 1.3.2215, the fixed old version this test starts from; the program prints them all and the rest of its output on top. Node ends a program whose output passes 1,048,576 bytes. The same case passed on 1.3.2412. The exact size in the red run was not recorded.
- Ended windows, measured: on this machine twelve new scripts started at once wait up to 2.1 seconds for the macOS scan of new files; started through the shared helper, 0.02 seconds.
- Read in the code: the manager gives each tmux question 5 seconds and treats no answer as "still alive". The test's script was new in every case, so its first start fell into exactly that question.
- Reproduced: with a first start of 6 seconds the old text fails with the message of 21 December ("expected 'completed' to be 'failed'"), with 25 seconds with the second message of that day ("expected +0 to be 1"). That the wait was that long on 21 December is inferred; it was not recorded.
- Not known: what ended the window on 23 December ("no such window") between its opening and the next command. 2,800 starts of the old form did not show it by themselves; ending the program by hand in that gap gives the same message. The new form has no such gap.

## What changes

Members: release texts, ended windows.
- `tests/e2e/migrate-defers-child-process.test.ts`: the test may read 64 MiB from the program it starts.
- `tests/unit/dead-job-pane-cleanup.test.ts`: the tmux script is written with `writeStandInScript`; one tmux command sets that ended windows are kept and then opens the window. The waiting loop and its start signal are gone, because nothing has to be set afterwards.

## 1. Over-block

None. No check became stricter.

## 2. Under-block

None known. Every expectation of both tests is unchanged. That the release texts grow with every version is not changed here. The setting now holds for the whole private tmux server of one case instead of one window; within a case all windows use the same setting.

## 3. Level-of-abstraction fit

The limit and both starts stood in the tests, and that is where they are changed. The product reads the same output with 64 MiB already. The scan of new files is handled by the shared helper.

## 4. Signal vs authority compliance

No authority: two tests.

## 4b. Judgment-point check

No judgment point.

## 5. Interactions

None with each other. Uses tests/helpers/standInScript.ts, on main since pull request 5018.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

A good change is not refused because a machine was busy.

## Self-action
unbounded-self-action: no new loop, timer or retry; one waiting loop is removed.

## Simplest robust route
simplestRobustRoute: this is it: the wait is removed, not given more time.

## 7. Multi-machine posture
machine-local BY DESIGN: the same file on every machine that runs the lane.

## Team posture
No person's content is stored or shown.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the kept run records since 20 December 2026 for this file, the changes issued today, the history of the test, the shared test helpers
- **Found:** the helper of pull request 5018, made for exactly this wait, and pull request 4962, which changed what this test expects but not how it starts its programs
- **Differs:** pull request 5018 changed seven other tests and not this one.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-23; the answer is recorded in the pull request's description.

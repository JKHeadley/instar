# Side-Effects Review — Six test files start linked stand-ins instead of new script files

**Version / slug:** `group-six-tests-start-linked-stand-ins`

**Change class:** no-behaviour-change — six test files, no product code

## Three questions

1. **Harm removed, and how often:** macOS asks Apple over the internet at the first start of every new program file, one question at a time for the whole machine. On 24 December 2026 these questions were answered slowly (median 128 to 337 ms) and the full run grew from 584 to 601 seconds. About 130 such questions came in a minute, most of them from small scripts that tests write for themselves.
2. **Smallest change:** the six files write their stand-ins with the shared helper that is there already (`writeStandInScript`). Its files are links to one script, which macOS knows after the first start.
3. **Left out on purpose:** tests that start a private copy of Node stay as they are, because that copy is what they test. `codex-arm-self-destruct-real-tmux` stays as it is, because it would save one scan only. `instar-worktree-create` has 19 scans, but its folder looks like our own source, where the helper may not delete; it waits for a small change of the helper. No second helper, no setting of macOS, no change to the helper.

## What is known and what is inferred

- Known: twelve new script files led to twelve questions to Apple and 123 ms (same text) or 187 ms (own text) for each start; twelve links to one script led to one question and 28 ms for each start. Tried on 24 December 2026, 23:33 PT, on a Mac that was in use, so the times are rough and the counts are firm.
- Known: macOS writes down each scan of a new program file. On a test machine, one file at a time, before and after: `session-management-e2e` 22 and 1, `nuke-c-min` 20 and 2, `session-resume-e2e` 10 and 0, `topic-framework-dispatch` 9 and 1, `safe-merge-constitution-counterpart` 8 and 0, `safe-merge-change-class-second-read` 14 and 1. Other work on that machine is in these numbers too: a second count after the change gave the same or up to 4, and 23 for `session-management-e2e`, in bursts that do not follow its cases.
- Known: not every question belongs to a scan. In `session-management-e2e` the questions went from 24 to 16 only; what asks the others was not found.
- Known: the same text in a new file is asked again; only a link to the same file is not.
- Known: a stand-in written with the helper gets the same arguments, the same input and the same name of itself, and ends with the same code.
- Inferred: how much shorter the full run becomes. The questions of all tests stand in one queue, and these six files are a part of it.

## What changes

- `tests/e2e/session-management-e2e.test.ts`, `tests/e2e/session-resume-e2e.test.ts`, `tests/e2e/nuke-c-min.test.ts`, `tests/integration/safe-merge-constitution-counterpart.test.ts`, `tests/integration/topic-framework-dispatch.test.ts`: the stand-ins are written with the helper; their text is the same.
- `tests/integration/safe-merge-change-class-second-read.test.ts`: its stand-in is a Node program. It is a data file now, started by a stand-in of one line. Its text is the same.
- No case is added, changed or removed.
- The same repair for `tests/unit` is a change of its own by Scaling the Test Line; the two belong together.

## 1. Over-block

None. Nothing is blocked.

## 2. Under-block

None.

## 3. Level-of-abstraction fit

In the tests that write the stand-ins. The helper stands beside them and is used by other tests already.

## 4. Signal vs authority compliance

No authority: tests only.

## 4b. Judgment-point check

No judgment.

## 5. Interactions

The common script lies in the temporary folder and is only read. Each stand-in has its own text beside it, in the folder of its own case.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

Nothing a person sees.

## Self-action
none.

## Simplest robust route
simplestRobustRoute: Required outcome: fewer questions to Apple in a full run, with the same tests. Switching the question off was left out, because it is a protection of the machine. Longer time limits were left out, because they do not make the run shorter. Failure prevented: a slow answer from outside lengthens every full run. Guard: the helper refuses a text that is no plain shell script.

## 7. Multi-machine posture
machine-local BY DESIGN: Tests only. The stand-ins exist for the length of one case, in the temporary folder of the machine that runs the test, and only that machine starts them. No other machine could use them, so there is nothing to share.

## Team posture
Who may see or act stays as it is: only test files change, no list, page or right is touched.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the tests under `tests/integration` and `tests/e2e` that write a program file, and the helpers for stand-ins
- **Found:** `writeStandInScript`, used by sixteen test files already
- **Differs:** nothing new is built; six more files use it.

## Constitution check

25 December 2026, 00:15 PT: one run on this text, completed, 112 standards, one point: the paper gave no reason why the stand-ins belong to one machine. Answer: the reason is written under the question about several machines. An earlier run on the first draft (24 December 2026, 23:38 PT, completed) had one point too: its own result was not filled in yet. After the second run only this paragraph, that reason and the numbers of the test runs were added; one more file was taken out again.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). 2026-12-25.

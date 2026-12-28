# Side-Effects Review — Tests Do Not Sit And Wait

**Version / slug:** `group-testcut-three`
**Change class:** no-behaviour-change — only test files change: tests that ran on a copy of the code, repeated another test or waited for real seconds, counted on 26 December 2026

## What this change holds

Harm. Twenty test files waited for real seconds until a time limit had passed, although nothing was checked in that time. Every landing pays for that.
Smallest change. The test moves the clock forward itself, moves the recorded start back, or hands in a shorter limit where the program already allows one. 13 case titles go, 4 come in (a case with a list of inputs counts once). A table in the review file names what still covers each removed case.
Left out. No test that alone guards data, money, access or messages goes. Tests that were suspected and turned out to be needed stay as they were.

## Decision points

None. Tests decide nothing in the running program.

## Over-block and under-block

Named and accepted: a moved clock does not show how long the real program takes. The limits themselves are still checked.

## Failure modes

A moved clock could skip a step the real time would have shown. Where a repeated try is the point, the test therefore waits for real tries after the jump. The change is one commit that can be taken back alone.

## What still covers each removed case

"In place" means: the same file now runs the real code, or one case holds the assertions of several.

| test file | cases out / in | what still covers it |
|---|---|---|
| e2e/job-run-history-lifecycle.test.ts | 0 / 0 | No case removed; only set-up, waiting or wording changes. |
| e2e/lifecycle.test.ts | 0 / 0 | No case removed; only set-up, waiting or wording changes. |
| e2e/mobile-health-issues-alive.test.ts | 0 / 0 | No case removed; only set-up, waiting or wording changes. |
| e2e/telegram-origin-transient-config-read.test.ts | 1 / 1 | In place. The kept-snapshot case and the 30 s bound case share one boot, and the bound is passed by moving the clock 31 s. Also: "keeps sending through a read that only ran out of time, and stops once the kept snapshot passes its 30 second bound" |
| e2e/threadline/OfflineQueueE2E.test.ts | 0 / 0 | No case removed; only set-up, waiting or wording changes. |
| e2e/threadline/pairing-handshake-production-path.test.ts | 0 / 0 | No case removed; only set-up, waiting or wording changes. |
| e2e/watchdog-test-runner-progress-alive.test.ts | 0 / 0 | No case removed; only set-up, waiting or wording changes. |
| integration/feedback-factory-process-job-body.test.ts | 0 / 0 | No case removed; only set-up, waiting or wording changes. |
| integration/session-lifecycle.test.ts | 5 / 0 | tests/e2e/session-management-e2e.test.ts: "should spawn a session, track it in state, and detect completion"; tests/e2e/session-management-e2e.test.ts: "should capture visible output from a running session"; tests/e2e/session-management-e2e.test.ts: "should kill a running session and update state"; tests/e2e/session-management-e2e.test.ts: "should enforce max sessions limit for job spawns" |
| integration/subscription-relogin-routes.test.ts | 0 / 0 | No case removed; only set-up, waiting or wording changes. |
| integration/telegram-origin-mesh.test.ts | 1 / 1 | In place. The four unsigned-change cases share one boot and run in a loop with labelled assertions. The seconds are an estimate of set-up time, not pure waiting. Also: "refuses unsigned deadline, prepared-at, attempts and derivations changes before admission or send" |
| integration/telegram-origin-test-groups.test.ts | 0 / 0 | No case removed; only set-up, waiting or wording changes. |
| integration/telegram-origin-tokenless-forward.test.ts | 0 / 0 | No case removed; only set-up, waiting or wording changes. |
| integration/telegram-origin-worker-recovery.test.ts | 0 / 0 | No case removed; only set-up, waiting or wording changes. |
| unit/ProjectRoundExecution.test.ts | 5 / 2 | In place. One git repository is built once and copied per case; resume limits set to 1 and 2 where only the 1 s and 2 s pauses were sat out; three cases on an unstartable child became one and two worktree cases became one, all assertions kept. Also: "allocates a worktree for the first item and appends .worktrees/ to .git/info/exclude"; "DISCRIMINATING: an unstartable child resolves as a failed round that names the start failure and spends no resume attempt" |
| unit/antigravity-oneshot.test.ts | 0 / 0 | No case removed; only set-up, waiting or wording changes. |
| unit/job-cost-runner/JobScheduler-script-runner.test.ts | 0 / 0 | No case removed; only set-up, waiting or wording changes. |
| unit/localVerify/LocalVerifyService.test.ts | 1 / 0 | "reports ownership loss and takes no action when a replacement merge hold opens during tree proof"; "(a) the mismatch puts the entry back at the head ... and (c) no error record is written for a mismatch ..."; "an unclean exit (server died mid-run) also counts as an interruption" |
| unit/org-action-check.test.ts | 0 / 0 | No case removed; only set-up, waiting or wording changes. |
| unit/telegram-reply-no-secret-argv.test.ts | 0 / 0 | No case removed; only set-up, waiting or wording changes. |

## Cases that came in with the repair of a real bug

Looked up case by case: the commit that first brought each removed case, and whether it names a repair. A case written for a real bug goes only if another test turns red for the same bug. Where that was not shown, the case is back in its file, word for word.

**Not dropped but moved: every check stands, with the same input, inside another case.**

- e2e/telegram-origin-transient-config-read.test.ts: "keeps sending through a read that only ran out of time" -> first half of the renamed 'keeps sending ..., and stops once ...'
- e2e/watchdog-test-runner-progress-alive.test.ts: "does not judge or interrupt it, and says why, while its CPU time is climbing" -> same title under 'two polls a real sample gap apart'; same inputs and expects, shared gap
- e2e/watchdog-test-runner-progress-alive.test.ts: "still interrupts — and now announces — a run whose CPU time has stopped moving" -> same title under 'two polls a real sample gap apart'; same inputs and expects, shared gap
- unit/ProjectRoundExecution.test.ts: "DISCRIMINATING: an unstartable child resolves as a failed round instead of crashing the process" -> in 'DISCRIMINATING: ... names the start failure and spends no resume attempt' (same args)
- unit/ProjectRoundExecution.test.ts: "DISCRIMINATING: the reason NAMES the start failure rather than reporting exhausted attempts" -> in 'DISCRIMINATING: ... names the start failure and spends no resume attempt' (same args)
- unit/ProjectRoundExecution.test.ts: "DISCRIMINATING: a start failure does not burn the resume-attempt budget" -> in 'DISCRIMINATING: ... names the start failure and spends no resume attempt' (same args)

## Self-action

None.

## Class-Closure Declaration

`unbounded-self-action`: n/a, only tests change and no action is added.

## Signal vs authority

Unchanged. No check and no permission of the program changes; only tests.

## Multi-machine posture

machine-local BY DESIGN: the change is program code and holds no state that machines could share. The removed code never stored anything in use. An update replaces the whole installed package, so on every machine the removed files disappear with it and no migration is needed.

## Team posture

There is no new permission.

## Rollback cost

Reinstall the previous version. Nothing is stored.

## Seen before

- **Searched:** open and landed changes to the twenty files, and the reader notes of the second lane.
- **Found:** another change treats the waits that need a new option in the program; its files are not in this one.
- **Differs:** here nothing in the program is touched.

## Constitutional review

One run on 27 December 2026, 113 standards, two possible findings, each answered:

- **One row said "no case removed" and "one duplicate removed".** Right: the note was older than the commit, that case had been put back. The count from the commit was correct, and rows without a removed case no longer repeat such notes.
- **Who may see what.** Only test files change. No access, no default and no sharing is touched.

## Second-pass review

**simplestRobustRoute** Outcome: the same checks without the waiting. Failure prevented: every change waits for seconds in which nothing is checked. Simpler route: leaving out these cases would be shorter and would lose checks. Guard: the same files run green, and what a reader found missing was put back.

**Reviewer:** A reader who had not written the change read all twenty files against their old versions. One repair was named and made: after the clock is moved, the test waits until the program has really tried again, so the case can no longer pass without checking anything. One case was put back, because no other test held it. PASS on b8a72f50. The last question was whether the test that ends a session runs in the complete test: it does, seen in a complete result.

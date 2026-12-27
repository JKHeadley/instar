# Side-Effects Review — Group: main is tested once in full at the code host, and the job list calls only late jobs late

**Version / slug:** `group-one-full-run-of-main-and-honest-late-jobs`

**Change class:** correction — corrects: observed: counted on 27 December 2026 from 30 runs, the check of main at the code host ran most files two or three times, took over an hour, and gave a result for about one landing an hour; on 26 December 2026 a job whose check had found nothing to do that same day was shown as 22 days past its next run; on 26 December 2026 the code still kept, for a job that is switched on again, the next time from before it was switched off, so the pages call it late although it missed nothing — surface: the main branch workflow and the job list in the console and in the phone app and the saved next time of a job

1. **Harm, one per member:** (1) After a landing the code host tests main once more. Its eight unit jobs ran a list that also holds the integration and end to end files, so those ran three times, on two Node versions. A run took 62 to 78 minutes, and only about one landing in an hour got a result. At the same time 126 unit files were never run there, among them all Threadline unit files. (2) Some jobs have a small check in front that says whether there is work. When it said nothing to do, nobody moved the saved next time on. On 26 December 2026 the page showed a job as 22 days past its next run although its check had answered that same day. A job that is really late looks the same, so the word late says nothing. (3) A job that was off for some days and is switched on again kept the old next time. The page and the app then called it late until its next run, although nothing was missed. Seen in the code and tried on 26 December 2026.
2. **Smallest change:** (1) Each of the three kinds runs its own full configuration, in three parts: nine jobs instead of ten, every file once, none left out. Node 24 moves into its own workflow, once a day. (2) When the check ends with exit 1, without a signal and without any error text, the scheduler saves the next regular time. LIVE: on with the installation. (3) When the running scheduler loads the job list again and a job that was off is now on, its saved next time becomes the next regular one. LIVE: on with the installation.
3. **Left out:** (1) No test is removed. The list that decides about a merge without our own machines names the new jobs and still asks for all of them. (2) When a job runs, its retries, its count of failures, its last run and result, the alert about silent jobs, and both pages. (3) A restart proves nothing, so the old time stays and a missed run still shows. The same holds for a job file changed while the server is off, for a job set for another machine and for a machine that may not write.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Every file runs once there, in nine jobs instead of ten | group-one-full-run-of-main-and-honest-late-jobs.md | upgrades/side-effects/one-full-run-of-main-and-honest-late-jobs.eli16.md |
| A job that was missed is still shown as late | group-one-full-run-of-main-and-honest-late-jobs.md | upgrades/side-effects/one-full-run-of-main-and-honest-late-jobs.eli16.md |
| A run that was missed is still shown as late | group-one-full-run-of-main-and-honest-late-jobs.md | upgrades/side-effects/one-full-run-of-main-and-honest-late-jobs.eli16.md |

The first member stands alone. The third stands on the second, and both change src/scheduler/JobScheduler.ts. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen in use or measured, and the first is independent of the other two. One test run serves them. The first can be undone alone, the second only together with the third.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** the third member uses the writing step of the second; the first is independent of both.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A file that never ran on Linux in the run of main may be red there for a reason of its own. It is then repaired, not left out again; no landing waits for that run. A job that was late before it was switched off loses that word when somebody switches it on again, because that starts a new schedule.
2. **Under-block:** A fault that only Node 24 shows on that system is seen up to a day later. A check that breaks, is stopped or writes an error text does not count as an answer, so its job is still shown as late. A job switched on while the server is off is still called late until its next run.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. The run of main reports and blocks no landing. See docs/signal-vs-authority.md.
5. **Interactions:** the second and the third change the same file, and the third uses the writing step of the second. The names of the jobs stand in the workflow and in scripts/safe-merge.mjs, and a test compares the two. Switching on again uses the writing step that the check for nothing to do brings.
6. **External surfaces:** Other names of the jobs in the run of main at the code host, and one daily run there; The word late no longer stands beside a job whose check found nothing to do; The word late no longer stands beside a job that was just switched on again.
7. **Multi-machine posture:** machine-local by design: each machine keeps the records of its own jobs, and the run of main happens at the code host.
8. **Rollback cost:** revert the commit. The saved times are ordinary next times and stay valid; the next run of main uses the old jobs.

## Framework generality

The scheduler of the server keeps the record of a job, whether claude-code, codex-cli or gemini-cli runs it. The run of main tests all of them as before.

## Self-action

unbounded-self-action: one daily run at the code host is added. It tests Node 24 once a day, one run at a time with a limit per job, reports, and does not repeat itself after a red. No job or timer is added in the server.

## Tests

- The run of main: joined with main, all 2969 cases of the 65 named files pass, none skipped. The nine jobs themselves run for the first time on main after the landing. A trial of ten parts on the same free machines ran every file once.
- The check that finds nothing to do: without the repair, with the new tests, 5 of 9 cases of the two test files pass and exactly four fail; with it, joined with main, all 1164 cases of the 101 named files pass (885 unit, 106 integration, 173 end to end). Three more are switched off in main itself.
- The job that is switched on again: without the repair, with the new tests, 13 of 17 cases of the three test files pass and exactly four fail; with it, joined with main, all 1634 cases of the 127 named files pass (1327 unit, 130 integration, 177 end to end). The same three are switched off in main itself.

## 6b. Operator-surface quality

No new text or button. The word late stands beside fewer jobs.

## 6c. Delight the user

The word late means again that a run was missed, and main gets one full result sooner after a landing.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop or retry. One daily run is added at the code host; it only tests and reports. In the server no job starts more often or earlier: only the saved next time is written, once for each clean answer of a check and once for each job that is switched on again.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run each), every run completed; every point is answered in the member's record: five points for the run of main, all answered in the text, one point for the check that finds nothing to do, answered in the text, two points for the job that is switched on again, both answered in the text.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The run of main at the code host tests every file once

### What this change holds

Harm. After a landing the code host tests main once more. Its eight unit jobs ran a list that also holds the integration and end to end files, so those ran three times, on two Node versions. A run took 62 to 78 minutes, and only about one landing in an hour got a result. At the same time 126 unit files on the exclude list of that configuration were never run there, among them all Threadline unit files.
Smallest change. Each of the three kinds runs its own full configuration, in three parts: nine jobs instead of ten, every file once, none left out. Node 24 moves into its own workflow, once a day. Ladder Operations reads that daily run every morning and reports a red one.
Left out. No test is removed. The list that decides about a merge without our own machines names the new jobs and still asks for all of them.

### Decision points

None at landing. The list of required jobs in scripts/safe-merge.mjs is used only where our own test machine does not decide; it names the new jobs, thirteen in all, and a test compares it with the workflow file.

### Over-block and under-block

A file that never ran on Linux in this run may be red there for a reason of its own. It is then repaired, not left out again.

### Failure modes

If one part fails, the others go on and the run is red, as before. If a job is renamed in the workflow but not in the list, a test turns red.

### Self-action

The daily workflow starts by itself once a day. It only tests and reports; it is limited to 70 minutes per job and one run at a time.

### Class-Closure Declaration

`unbounded-self-action`: n/a, a workflow is divided differently and no action is added.

### Signal vs authority

Unchanged. The run reports on main and blocks no landing; the required status stays instar/local-verify.

### Multi-machine posture

machine-local BY DESIGN: the workflows run at the code host. Nothing on our machines changes.

### Team posture

There is no new permission.

### Rollback cost

Take the commit back. The next run of main uses the old jobs.

### Seen before

- **Searched:** changes to ci.yml since November and the notes on its Node versions.
- **Found:** the note of 21 November that took these jobs out of pull requests, and the split into four parts before it.
- **Differs:** the parts are kept; only the list each part gets is corrected.

### Constitutional review

One run on 27 December 2026, 113 standards, five possible findings, each answered:

- **The limit of 70 minutes per job has no measured reason.** It has: the same limit stands on these jobs today, after a run was cut off at 50 minutes on 10 November. It only ends a job that hangs.
- **A fault that only Node 24 shows is seen up to a day later.** True, and accepted. Our own test machine runs Node 24 on every change before it lands; this daily run is the second look on another system. Ladder Operations reads it every morning.
- **A test of the configuration does not prove that every file ran.** True. The trial on the same machines compared the files that ran with the full list: every file once. The first run on main is read part by part.
- **A daily run is an action of its own.** It starts once a day, one at a time, with a limit per job, and changes nothing. It does not repeat itself after a red.
- **Who sees the results.** Unchanged: everybody who can read the repository.

### Second-pass review

**simplestRobustRoute** Outcome: main gets one complete result per run, soon. Failure prevented: a net that is slow because it repeats, and has a hole nobody sees. Simpler routes: only taking out Node 24 would still run files twice; only more parts would use more places. Guard: a test asks that each kind runs its own configuration in exactly as many parts as there are jobs.

**Reviewer:** No Security Stalls, who did not write it, read the whole change on 27 December 2026: CODE PASS on cda18e8d. In the first version one test still expected eight unit jobs; it was repaired and the whole change was read again. Asked for: the result of each part of the first run on main.

## Member: A job whose check found nothing to do is not shown as late

- **Harm:** some jobs have a small check in front that says whether there is work. When it said "nothing to do", nobody moved the saved next time on. On 26 December 2026 the page showed a job as 22 days past its next run although its check had answered that same day. A job that is really late looks the same, so the word late says nothing.
- **Smallest change:** when the check ends with exit 1, without a signal and without any error text, the scheduler saves the next regular time. That is the convention of the scheduler for "nothing to do". Nothing else in the saved state changes.
- **Left out on purpose:** when a job runs, its retries, its count of failures, its last run and result, the alert about silent jobs, both pages. The saved time still goes before the live one: the live time always lies ahead, so with it no job could ever be shown as late.

### Summary of the change

runGateAsync in JobScheduler.ts reads the saved record after a clean "nothing to do" and saves it again with the next regular time, in one step.

### Decision-point inventory

One: was it a clean answer? Exit 1, no signal, no error text.

### 1. Over-block

None. A check that writes a remark next to its "nothing to do" still shows as late. That is on purpose: such a remark can say that something could not be read.

### 2. Under-block

A check that hides its own error text and ends with 1 counts as an answer. Four built-in checks do so for their last program; they are named above.

### 3. Level-of-abstraction fit

Simplest sound route: the one place that already knows how the check ended.

### Framework generality

The same for every engine: the check runs before any session is started.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The retry is saved right after it on the same record, as before. A run that started meanwhile is read fresh, so its state stays.

### 6. External surfaces

The words "late" and "next run" in the job list of the console and of the phone app.

### 7. Multi-machine posture

The machine that runs the check writes its own record, as before. A machine that may not write leaves it alone.

### 8. Rollback cost

Revert the commit. The saved times stay valid and are written again at the next run.

### Conclusion

The word late in the job list means something again. After the installation the job list is read once: a job whose check answered cleanly since then is not late.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or further try is added.

### Evidence pointers

tests/unit/job-check-nothing-to-do-next-time.test.ts, tests/e2e/job-nothing-to-do-is-not-late.test.ts. After the installation the job list is read once: a job whose check answered cleanly since then is not late.

### Seen before

- **Searched:** every place that sets the next time, every reader of it, the check before a job, the sweep for missed runs, the sleep rule, open pull requests and waiting changes.
- **Found:** a start or an end of a run writes the next time; a "nothing to do" wrote nothing. Only the two pages read the saved time. The sweep uses the last run and the sleep rule uses the live times, so nothing starts or stops differently.
- **Found:** exit 1 alone proves little. A small program that crashes ends with 1 too, and so did checks whose server did not answer. They write an error text, and then the old time stays.
- **Limit:** a check that throws its own error text away cannot be told from a clean answer. Four of the built-in checks do that for their last program: templates-drift-verifier, degradation-digest, memory-hygiene and attribution-review. They are named here and not changed; each is asked again at its next time.
- **Set aside:** a job that is switched on again after some days still shows the time from before. After a restart its record looks exactly like a missed run, so it needs a record of its own.
- **Differs:** the alert about silent jobs keeps its own, wider rule for "nothing to do".

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named one point; it is answered here.

- **Verify the State, Not Its Symbol.** Right as a limit, and it is named in the record. Exit 1 without an error text is the convention of the scheduler for "nothing to do", not a proof that every source was read. The rule is stricter than the exit code alone, which is what the alert about silent jobs uses today. Four built-in checks throw their own error text away; a crash there can pass as an answer, and the job is asked again at its next time. In the other direction the doubt is kept on purpose: a remark next to the answer can say that a source could not be read, so the job still shows as late. Only the time on the page depends on this; no job starts, stops or alerts differently.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** PASS on the code

- Read on 26 December 2026, on head 6e8f0b7b, the whole difference. Only exit 1 without a signal and without error text moves the saved next time. Reading and saving stand in one step, so an active run keeps its other fields. A failed save is logged, and the skip and its retry go on. The skip record stays before it.
- The four built-in checks that hide their error text, named in this record, were confirmed.
- Asked for by the reviewer before the code: the count of those checks, and the case of a run that is active meanwhile. Both are in.
- The change was later joined with a newer main. The lines are the same as on the head read before; one case was made sharper. Read again by Ladder Operations on 26 December 2026: PASS.

Tier 1. Runtime file: src/scheduler/JobScheduler.ts. Test file: tests/unit/job-check-nothing-to-do-next-time.test.ts, tests/e2e/job-nothing-to-do-is-not-late.test.ts.

- **Harm removed.** Some jobs have a small check in front that says whether there is work. When it said "nothing to do", nobody moved the saved next time on. On 26 December 2026 the page showed a job as 22 days past its next run although its check had answered that same day. A job that is really late looks the same, so the word late says nothing.
- **Smallest change.** When the check ends with exit 1, without a signal and without any error text, the scheduler saves the next regular time. That is the convention of the scheduler for "nothing to do". Nothing else in the saved state changes.
- **Left out on purpose.** When a job runs, its retries, its count of failures, its last run and result, the alert about silent jobs, both pages. The saved time still goes before the live one: the live time always lies ahead, so with it no job could ever be shown as late.
- **Over-block and under-block.** Over-block and under-block: nothing is blocked. A clean "nothing to do" is no longer called late; a hidden crash can still pass as one, see the limit.
- **Failure.** If the record cannot be saved, that is written to the log, the old time stays, and the skip and its retry go on as before.
- **Does the server wait?** No wait is added.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that runs the check writes its own record, as before. A machine that may not write leaves it alone.
- **External surfaces.** The words "late" and "next run" in the job list of the console and of the phone app.
- **Rollback.** Revert the commit. The saved times stay valid and are written again at the next run.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that sets the next time, every reader of it, the check before a job, the sweep for missed runs, the sleep rule, open pull requests and waiting changes.
- **Found:** a start or an end of a run writes the next time; a "nothing to do" wrote nothing. Only the two pages read the saved time. The sweep uses the last run and the sleep rule uses the live times, so nothing starts or stops differently.
- **Found:** exit 1 alone proves little. A small program that crashes ends with 1 too, and so did checks whose server did not answer. They write an error text, and then the old time stays.
- **Limit:** a check that throws its own error text away cannot be told from a clean answer. Four of the built-in checks do that for their last program: templates-drift-verifier, degradation-digest, memory-hygiene and attribution-review. They are named here and not changed; each is asked again at its next time.
- **Set aside:** a job that is switched on again after some days still shows the time from before. After a restart its record looks exactly like a missed run, so it needs a record of its own.
- **Differs:** the alert about silent jobs keeps its own, wider rule for "nothing to do".

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named one point; it is answered here.

- **Verify the State, Not Its Symbol.** Right as a limit, and it is named in the record. Exit 1 without an error text is the convention of the scheduler for "nothing to do", not a proof that every source was read. The rule is stricter than the exit code alone, which is what the alert about silent jobs uses today. Four built-in checks throw their own error text away; a crash there can pass as an answer, and the job is asked again at its next time. In the other direction the doubt is kept on purpose: a remark next to the answer can say that a source could not be read, so the job still shows as late. Only the time on the page depends on this; no job starts, stops or alerts differently.

### Framework generality

The same for every engine: the check runs before any session is started.

## Member: A job that is switched on again is not shown as late

- **Harm:** the record of a job holds its next time. That time was written when the job ran, not when it was switched off or on. A job that was off for some days and is switched on again kept the old time. The page and the app then called it late until its next run, although nothing was missed. Seen in the code and tried on 26 December 2026.
- **Smallest change:** when the running scheduler loads the job list again, it still holds the list from before. A job that was off in the earlier list and is on in the new one has been switched on. Its saved next time becomes the next regular one. The writing step is shared with the change for a check that found nothing to do.
- **Left out on purpose:** a restart proves nothing, so the old time stays and a missed run still shows. The same holds for a job file changed while the server is off, for a job that stayed on, for a job set for another machine and for a machine that may not write. Last run, result, failures and retries are not touched.

### Summary of the change

refreshJobs in JobScheduler.ts compares the earlier list with the new one after the timers are set. moveNextTimeOn replaces a saved next time and nothing else.

### Decision-point inventory

One: was this job switched on? Only when the running scheduler held it as off and now holds it as on.

### 1. Over-block

None. A job switched on while the server is off is still called late until its next run.

### 2. Under-block

A job that was late before it was switched off is not called late after it is switched on again.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that takes over a changed job list, so the page, the app and a changed file are treated alike.

### Framework generality

The same for every engine: the scheduler of the server keeps the record.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

It stands on the change for a check that found nothing to do and shares its writing step.

### 6. External surfaces

One word fewer on the page and in the app: a job just switched on is not called late.

### 7. Multi-machine posture

Each machine keeps the records of its own jobs. A job switched on for another machine changes nothing here.

### 8. Rollback cost

Revert the commit. Times already written are ordinary next times.

### Conclusion

The word "late" after switching on no longer stands for a run nobody wanted. After the installation the next job that somebody switches on again is looked at on the page and in the app: it is not called late. No job is switched for it.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or further try is added.

### Evidence pointers

tests/unit/job-switched-on-again-next-time.test.ts, tests/integration/scheduler-live-state-lifecycle.test.ts, tests/e2e/job-switched-on-again-is-not-late.test.ts. After the installation the next job that somebody switches on again is looked at on the page and in the app: it is not called late. No job is switched for it.

### Seen before

- **Searched:** every place that writes or reads the next time, the ways a job is switched, the check for missed jobs at the start, open pull requests and waiting changes.
- **Found:** the check for missed jobs at the start looks at the last run and not at this time. It is not changed.
- **Found:** a job that never ran here has no saved time and is not called late. It gets none, or a run that another machine takes would later make it late. This rule now holds for the shared writing step as a whole.
- **Limit:** a job that was already late before it was switched off loses that word when somebody switches it on again, because switching on starts a new schedule. Existing history stays intact.
- **Limit:** if a job is switched on while the server is off, the old time stays, and the job is called late until its next run, as before.
- **Differs:** nothing found.

### Constitution check

One completed run, 113 standards, two possible points, both answered here.

- **Is a job called late on the word of an old time only?** In one case, and it is named under 1: the job was switched on while the server was off. The server then cannot tell a new wish from a run that was really missed. It leaves the old time, because a missed run that nobody sees is the greater harm. The word goes with the next run.
- **Is it proven in use before it counts as done?** The case from end to end switches the job on through the real server and gives its answer to the two functions with which the page and the app choose the word. After the installation the next job that somebody switches on again is looked at in both. No job is switched only to show it.

### Second-pass review

**Reviewer:** echo-ladder-operations for the code, echo-project-momentum for the rule; none of them the author
**Verdict:** PASS on the code and on the rule

- Code, read whole on 26 December 2026 on head 95317d00, and the small difference to ac75fc5d on the same day: only a job this running scheduler saw off and now sees on gets the live time. A restart, another machine, a machine that may not write and a broken record keep the old one. Both changes use one place for the writing.
- Rule, answered on 26 December 2026: switching on again starts a new schedule, so the older word "late" may go then. The reader asked not to promise that every missed run was written down; the paper says only that existing history stays intact.
- The change was later joined with a newer main. The lines are the same as on the head read before. Read again by Ladder Operations on 26 December 2026: PASS.

Tier 1. Runtime file: src/scheduler/JobScheduler.ts. Test file: tests/unit/job-switched-on-again-next-time.test.ts, tests/integration/scheduler-live-state-lifecycle.test.ts, tests/e2e/job-switched-on-again-is-not-late.test.ts.

- **Harm removed.** The record of a job holds its next time. That time was written when the job ran, not when it was switched off or on. A job that was off for some days and is switched on again kept the old time. The page and the app then called it late until its next run, although nothing was missed. Seen in the code and tried on 26 December 2026.
- **Smallest change.** When the running scheduler loads the job list again, it still holds the list from before. A job that was off in the earlier list and is on in the new one has been switched on. Its saved next time becomes the next regular one. The writing step is shared with the change for a check that found nothing to do.
- **Left out on purpose.** A restart proves nothing, so the old time stays and a missed run still shows. The same holds for a job file changed while the server is off, for a job that stayed on, for a job set for another machine and for a machine that may not write. Last run, result, failures and retries are not touched.
- **Over-block and under-block.** Over-block and under-block: nothing is blocked.
- **Failure.** If the record cannot be read or written, that is written to the log, the old time stays and the job is switched on all the same.
- **Does the server wait?** No wait is added, and no job starts more often or earlier.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine keeps the records of its own jobs. A job switched on for another machine changes nothing here.
- **External surfaces.** One word fewer on the page and in the app: a job just switched on is not called late.
- **Rollback.** Revert the commit. Times already written are ordinary next times.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that writes or reads the next time, the ways a job is switched, the check for missed jobs at the start, open pull requests and waiting changes.
- **Found:** the check for missed jobs at the start looks at the last run and not at this time. It is not changed.
- **Found:** a job that never ran here has no saved time and is not called late. It gets none, or a run that another machine takes would later make it late. This rule now holds for the shared writing step as a whole.
- **Limit:** a job that was already late before it was switched off loses that word when somebody switches it on again, because switching on starts a new schedule. Existing history stays intact.
- **Limit:** if a job is switched on while the server is off, the old time stays, and the job is called late until its next run, as before.
- **Differs:** nothing found.

### Constitution check

One completed run, 113 standards, two possible points, both answered here.

- **Is a job called late on the word of an old time only?** In one case, and it is named under 1: the job was switched on while the server was off. The server then cannot tell a new wish from a run that was really missed. It leaves the old time, because a missed run that nobody sees is the greater harm. The word goes with the next run.
- **Is it proven in use before it counts as done?** The case from end to end switches the job on through the real server and gives its answer to the two functions with which the page and the app choose the word. After the installation the next job that somebody switches on again is looked at in both. No job is switched only to show it.

### Framework generality

The same for every engine: the scheduler of the server keeps the record.

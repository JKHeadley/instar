# Side-Effects Review — Group: a job says when its part is switched off, and its next run knows the last

**Version / slug:** `group-jobs-explain-a-skip-and-remember-a-run`

**Change class:** correction — corrects: observed: Since 17 December 2026 agents reported jobs that raised an alarm because the part of the server their check asks was switched off on purpose.; Since 17 December 2026 an agent reported twice that each run of its jobs starts from nothing, because a job was told how to leave a note only if an earlier note existed. — surface: the job scheduler, its alarm and the list of skipped times on the page of a job and the start text of every job that a model runs, and its report to a person

1. **Harm, one per member:** (1) A job may ask a part of its own server first whether there is work. If that part is switched off, the scheduler saw only a failed check. From the third time on it raised an alarm, for some agents every day, and the job stood in the list as late. (2) A job that had never left a note never learned that it could, so each run began from nothing and did the same work again.
2. **Smallest change:** (1) When the check ends with the code for a refused answer, the scheduler asks the same address once itself. If the running server says that the part is not available, this is recorded as a reason of its own, without failure count and without alarm. LIVE: after the installation the ordering session looks at one job whose part is off. (2) Every job that a model runs is told how to leave a note. If the last run left none, the next one sees when it ended, how it went and the end of its stored result, marked as a record and not as an instruction. LIVE: the start of two runs of one job is read after the installation, and a week later the jobs that left a note are counted.
3. **Left out:** (1) A refused sign-in, a missing page, an internal error, no answer, a timeout, a server that is still starting, and an address elsewhere stay broken and alarm as before. (2) No model writes a summary, no row becomes larger, and jobs that are plain scripts are unchanged.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A switched-off part is no broken job | group-jobs-explain-a-skip-and-remember-a-run.md | upgrades/side-effects/jobs-explain-a-skip-and-remember-a-run.eli16.md |
| The next run of a job knows what the last one did | group-jobs-explain-a-skip-and-remember-a-run.md | upgrades/side-effects/jobs-explain-a-skip-and-remember-a-run.eli16.md |

In `JobScheduler.ts` S2714 changes what follows after a check that failed, before a job starts, and S2715 changes the start text and the report of a job that runs. S2715 was sealed on the head of S2714, and the joined run tests both together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both let a job say what really happened, and the second stands on the first in the same scheduler, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** A run that was skipped because its part is off is not a finished run, so the start text of the next run still shows the last real one.
- **Which setting removes it?** For the switched-off part no setting is added. For the notes between runs no setting is added.

## Side-effects questions

1. **Over-block:** None. The job did not run in such a case before the change either. A report that held nothing but a note is no longer sent, also when a call for attention stands only inside that note.
2. **Under-block:** A part that failed to start gives the same answer as one that was switched off. No alarm comes from this job then; the reason stands on its page. The last 500 characters of a run may leave out what mattered. The stored result stays whole in the history of the job.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The request carries the key the scheduler already uses for its own server and is never sent elsewhere. The start text gives information and no permission; old output is quoted, so it cannot act as an instruction. See docs/signal-vs-authority.md.
5. **Interactions:** A run that was skipped because its part is off is not a finished run, so the start text of the next run still shows the last real one. The record of the last run is not touched, so the next start text still shows what the last real run did. It stands on the change about switched-off parts. A run that was skipped for that reason is not a finished run and hides nothing.
6. **External surfaces:** The list of skipped times on a job page and the list of jobs; The report of a job in the chat and by e-mail.
7. **Multi-machine posture:** The scheduler asks only its own server on its own port. The history of the computer that runs the job is read; a run on another computer is not known there, as before.
8. **Rollback cost:** revert the commit, or one member's files. After a revert such jobs raise their alarm again; no stored data has to change. After a revert the start text and the reports are as before; stored notes stay readable.

## Framework generality

The check of a job runs before any session starts, so it is the same whichever engine runs the job. The start text names no program, so it is the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the three planned cases of 87 fail. With it all 46369 cases of the 2279 named files pass; 25 more are switched off in main itself.
- Without the change exactly the nine planned cases of 86 fail. With it all 21803 cases of the 374 named files pass; 3 more are switched off in main itself. One older test that wanted two start texts of a job to be equal now leaves the record of the last run out of the comparison.

## 6b. Operator-surface quality

One reason gets words of its own in the list of skipped times. No page changes for the notes between runs.

## 6c. Delight the user

A job no longer raises a false alarm, and its next run starts where the last one stopped.

The pictures come from a real browser with invented content.

The skipped times on the page of a job, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/a-switched-off-part-is-no-broken-job/before-390.png
- After: upgrades/side-effects/shots/a-switched-off-part-is-no-broken-job/after-390.png

- Before: upgrades/side-effects/shots/a-switched-off-part-is-no-broken-job/before-1280.png
- After: upgrades/side-effects/shots/a-switched-off-part-is-no-broken-job/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The scheduler adds one request of at most three seconds to a check that has already failed; there is no retry. The notes add no job; the next run is their reader.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - A switched-off part is no broken job: 2026-12-24 #5126 "A job alarm that was kept quiet is settled"; 2026-12-27 #5414 "A job that is switched on again is not shown as late"; 2026-12-26 #5399 "No missed-job notice for a switched-off job".
  - The next run of a job knows what the last one did: 2026-12-25 #5247 "A long note for the next run is cut, not dropped"; 2026-12-28 #5552 "A job run that a restart cut off is closed".
- **Differs:** A check that says there is nothing to do already counted as healthy; a refused one did not say why. A job was told about notes only when an earlier note was there.

## Constitution check

Checked for each change by 31 December 2026 (one check for the switched-off part; one check for the notes between runs), every run completed; every point is answered in the member's record: One completed check for the switched-off part with two points, both answered in the record, One completed check for the notes between runs with five points, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/a-switched-off-part-is-no-broken-job/before-390.png, upgrades/side-effects/shots/a-switched-off-part-is-no-broken-job/after-390.png, upgrades/side-effects/shots/a-switched-off-part-is-no-broken-job/before-1280.png, upgrades/side-effects/shots/a-switched-off-part-is-no-broken-job/after-1280.png. Before, each skipped time says that the pre-flight check failed, and the job stands under Needs a look. After, each skipped time says that the part it needs is switched off, and the job stands under Coming up. Nothing else on the page has moved, and at 390 points nothing is cut off. The data is made up.

## Member: A switched-off part is no broken job

- **Harm:** A job may ask a part of its own server first whether there is work. If that part is switched off, the server says so, but the scheduler saw only a failed check. From the third time on it raised an alarm, for some agents every day, and the job stood in the list as late. Nothing was broken.
- **Smallest change:** when the check ends with the web tool's code for a refused answer, the scheduler asks the same address once itself. If the running server says that the part is not available, this is recorded as a reason of its own, without failure count and without alarm.
- **Left out on purpose:** Everything else stays broken and alarms as before: a refused sign-in, a missing page, an internal error, no answer, a timeout, a server that is still starting or busy, the health page, more than one address, and an address elsewhere. A part that is unavailable because it failed to start gives the same answer as one that was switched off. It raises no alarm here; its reason stays visible on the job's page.

### Summary of the change

JobScheduler.ts repeats a single literal address of its own server after the check ended with code 22, and reads the answer. For a part that is off it records the reason, moves the saved next time on and closes the alarm. types.ts names the reason. schedule-model.js gives it words.

### Decision-point inventory

Is something broken? Only the server itself can say that a part is switched off, and only this one answer is accepted. In doubt the old alarm stays.

### 1. Over-block

Nothing is refused that ran before. The job did not run in such a case before the change either.

### 2. Under-block

A part that failed to start looks like one that was switched off. No alarm comes from this job then; the reason stands on its page.

### 3. Level-of-abstraction fit

Simplest sound route: The scheduler counts and alarms, so it decides here. Changing the check of each job would leave every job an agent wrote itself as it is. Simplest robust route: it starts with a check that has already failed, ends with one recorded reason, and is limited to one request, three seconds and the agent's own port.

### Framework generality

The check runs before any session is started, so it is the same whichever program runs the agent's jobs.

### 4. Signal and authority

No new authority. The request carries the key the scheduler already uses for its own server, and is never sent elsewhere; redirects are refused. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call.

### 5. Interactions

The change that tells the next run of a job what the last one did stands on top of this one. The record of the last run is not touched.

### 6. External surfaces

The list of skipped times on a job's page. The list of jobs shows the job under Coming up and no longer as late.

### 6b. Operator-surface quality

One reason gets words of its own in the list of skipped times on a job's page. No internal value is shown. At 390 pixels nothing runs off the side.

### 6c. Delight the user

Whoever opens such a job reads why it did not run and is not sent looking for a fault.

1. Clear visual hierarchy: nothing on the page moves; the job stands under Coming up instead of Needs a look.
2. One obvious next action: none is needed, and the page no longer suggests one.
3. Calm spacing and type: the usual line in the usual list.
4. No internal ids or raw formatting: the reason is a plain sentence.
5. Polish matched across surfaces: phone and computer width show the same.

The pictures show both versions with made-up data in Chrome on 31 December 2026. They do not show a live dashboard or a physical phone.

The skipped times on the page of a job. Phone width

- Before: upgrades/side-effects/shots/a-switched-off-part-is-no-broken-job/before-390.png

![Before: The skipped times on the page of a job. Phone width](shots/a-switched-off-part-is-no-broken-job/before-390.png)

- After: upgrades/side-effects/shots/a-switched-off-part-is-no-broken-job/after-390.png

![After: The skipped times on the page of a job. Phone width](shots/a-switched-off-part-is-no-broken-job/after-390.png)

The skipped times on the page of a job. Computer width

- Before: upgrades/side-effects/shots/a-switched-off-part-is-no-broken-job/before-1280.png

![Before: The skipped times on the page of a job. Computer width](shots/a-switched-off-part-is-no-broken-job/before-1280.png)

- After: upgrades/side-effects/shots/a-switched-off-part-is-no-broken-job/after-1280.png

![After: The skipped times on the page of a job. Computer width](shots/a-switched-off-part-is-no-broken-job/after-1280.png)

### 7. Multi-machine posture

The scheduler asks only its own server on its own port. A job that runs on another machine asks there.

### 8. Rollback cost

Revert the commit. The jobs alarm again; no stored data has to change.

### Conclusion

A part that was switched off on purpose is told as such, and every real fault keeps its alarm. The listed cases show this before the merge. After the installation the session that ordered it looks at one job whose part is off: a skipped time with the new reason and no alarm after three times. The agents that reported it are told where to look.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each such time leaves a dated entry with its reason. When the part is on again, the job runs at its next time.

### Evidence pointers

tests/unit/job-check-nothing-to-do-next-time.test.ts, tests/unit/console-schedule.test.ts and one end-to-end test of the job list. The listed cases show this before the merge. After the installation the session that ordered it looks at one job whose part is off: a skipped time with the new reason and no alarm after three times. The agents that reported it are told where to look.

### Seen before

- **Searched:** the scheduler's check, its alarm for silent jobs, the record of skipped times, the job page, the start state of the server, and the routes that answer when a part is off.
- **Found:** a check that says there is nothing to do already counts as healthy, moves the next time on and closes an alarm.
- **Used again:** that way, the record of skipped times, and the mark of a starting server.

### Constitution check

One completed run on 31 December 2026 at 15:23 Pacific, 113 standards, 2 possible points. Both are kept:

- **An unavailable part is not proof of a switch (Verify the State, Not Its Symbol):** kept, and named in the paper as the limit. The job's own check cannot repair either case, and a part that failed to start is reported by the server itself. What was really seen is the other side: alarms, for some agents daily, about parts that were switched off on purpose. The reason stays dated on the job's page.
- **One address, one request, three seconds (Judgment Within Floors):** kept. These bounds decide only when an alarm may be left out. Outside them the check counts as broken and alarms as before, so nothing real is missed because of them.

### Second-pass review

**Reviewer:** echo-jobs-projects-and-one-source-of-truth, a session that did not write the code, on 31 December 2026. It also wrote these papers; the finished package is read by echo-claude-builder-three.

**Verdict:** PASS on the code

1. A first version saved the skipped time as if it were a run. That would have hidden the result of an earlier failed run, and a job that never ran would have become late. It was returned. Now the record of the last run stays as it was, and only a next time that exists moves.
2. A busy server that asks to come again later is not taken for a switched-off part.
3. The second request goes only to the own server on its own port, follows no redirect and ends after three seconds.
4. The reason closes an alarm that was already counting, in the same way as a check that found nothing to do.
5. A part that failed to start cannot be told from one that was switched off. This is named as a limit.
6. The pictures were taken by the reviewer: `upgrades/side-effects/shots/a-switched-off-part-is-no-broken-job/before-390.png`, `upgrades/side-effects/shots/a-switched-off-part-is-no-broken-job/after-390.png`, `upgrades/side-effects/shots/a-switched-off-part-is-no-broken-job/before-1280.png`, `upgrades/side-effects/shots/a-switched-off-part-is-no-broken-job/after-1280.png`. At both widths the reason is readable and nothing is cut off.
7. The reviewer ran no tests. The test runs, the type check and the code rules are listed apart.

Tier 1. Runtime file: src/scheduler/JobScheduler.ts, src/core/types.ts and dashboard/console/schedule-model.js. Test file: tests/unit/job-check-nothing-to-do-next-time.test.ts, tests/unit/console-schedule.test.ts and one end-to-end test of the job list.

- **Harm removed.** A job may ask a part of its own server first whether there is work. If that part is switched off, the server says so, but the scheduler saw only a failed check. From the third time on it raised an alarm, for some agents every day, and the job stood in the list as late. Nothing was broken.
- **Smallest change.** When the check ends with the web tool's code for a refused answer, the scheduler asks the same address once itself. If the running server says that the part is not available, this is recorded as a reason of its own, without failure count and without alarm.
- **Left out on purpose.** Everything else stays broken and alarms as before: a refused sign-in, a missing page, an internal error, no answer, a timeout, a server that is still starting or busy, the health page, more than one address, and an address elsewhere. A part that is unavailable because it failed to start gives the same answer as one that was switched off. It raises no alarm here; its reason stays visible on the job's page.
- **Over-block and under-block.** One more request to the agent's own server, only after a check has failed with that one code, with a limit of three seconds.
- **Failure.** If the second request fails, is not understood or takes too long, the check counts as broken, as before.
- **Does the server wait?** At most three seconds, once for each such check, outside the main work of the server.
- **Layer and authority.** No new authority. The request carries the key the scheduler already uses for its own server, and is never sent elsewhere; redirects are refused. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The scheduler asks only its own server on its own port. A job that runs on another machine asks there.
- **External surfaces.** The list of skipped times on a job's page. The list of jobs shows the job under Coming up and no longer as late.
- **Rollback.** Revert the commit. The jobs alarm again; no stored data has to change.
- LIVE: on with the installation

### Seen before

- **Searched:** the scheduler's check, its alarm for silent jobs, the record of skipped times, the job page, the start state of the server, and the routes that answer when a part is off.
- **Found:** a check that says there is nothing to do already counts as healthy, moves the next time on and closes an alarm.
- **Used again:** that way, the record of skipped times, and the mark of a starting server.

### Constitution check

One completed run on 31 December 2026 at 15:23 Pacific, 113 standards, 2 possible points. Both are kept:

- **An unavailable part is not proof of a switch (Verify the State, Not Its Symbol):** kept, and named in the paper as the limit. The job's own check cannot repair either case, and a part that failed to start is reported by the server itself. What was really seen is the other side: alarms, for some agents daily, about parts that were switched off on purpose. The reason stays dated on the job's page.
- **One address, one request, three seconds (Judgment Within Floors):** kept. These bounds decide only when an alarm may be left out. Outside them the check counts as broken and alarms as before, so nothing real is missed because of them.

### Framework generality

The check runs before any session is started, so it is the same whichever program runs the agent's jobs.

## Member: The next run of a job knows what the last one did

- **Harm:** A job can leave a note for its next run. It was told so only when an earlier note was there. A job that had never left one never learned that it could, so each run began from nothing and did the same work again.
- **Smallest change:** every job that a model runs is told how to leave a note. If the last run left none, the next one sees when it ended, how it went and the end of its stored result, marked as a record and not as an instruction.
- **Left out on purpose:** No model writes a summary, no row becomes larger, and jobs that are plain scripts are unchanged. A run whose whole output is a note sends no report, also when a call for attention stands only inside that note. The note is kept for the next run, and repeated failures still raise their alarm.

### Summary of the change

JobRunHistory.ts finds the last finished run of the job itself, without side runs. JobScheduler.ts builds the start text from it and takes complete notes out of the chat report, the e-mail and the stored result. The original text is still used for the call for attention and for storing the note.

### Decision-point inventory

What does the next run need? What happened last, and the newest note. Both come from the history. Old output is quoted, so it cannot act as an instruction.

### 1. Over-block

A report that held nothing but a note is no longer sent.

### 2. Under-block

The last words of a run may leave out what mattered. The note of the job itself stays the better way. The stored result stays in the job's history and can be read there.

### 3. Level-of-abstraction fit

Simplest sound route: The scheduler writes the start text and the report, so both are changed there and in one place. Simplest robust route: it starts with the history that exists, ends with a few lines in the start text, and is limited to one last run, one older note and five hundred characters.

### Framework generality

The text is part of the job's start and names no program, so it is the same whichever program runs the agent's sessions.

### 4. Signal and authority

No new authority. The text gives information and no permission. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call.

### 5. Interactions

It stands on the change about switched-off parts, which touches other places of the same file. A run that is skipped because its part is off is not a finished run and hides nothing.

### 6. External surfaces

The report of a job in the chat and by e-mail: notes to the next run are taken out before the text is shortened. No dashboard page changes.

### 7. Multi-machine posture

The history of the machine that runs the job is read. A run on another machine is not known here; that is as before.

### 8. Rollback cost

Revert the commit. The start text and the reports are as before; stored notes stay readable.

### Conclusion

A run knows what the last one did, and a person reads the result without internal notes. The nine listed cases show this before the merge. After the installation the session that ordered it reads the start of two runs of one job: the first is told about notes, the second sees the first. A week later it counts how many jobs left a note.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each run leaves its result in the history as before; the next run is the reader.

### Evidence pointers

tests/unit/JobScheduler.test.ts, tests/unit/JobScheduler-email.test.ts and tests/unit/security-preflight-scheduler.test.ts. The nine listed cases show this before the merge. After the installation the session that ordered it reads the start of two runs of one job: the first is told about notes, the second sees the first. A week later it counts how many jobs left a note.

### Seen before

- **Searched:** how the start text of a job is built, the history of runs, the reports to a person by chat and by e-mail, and the alarm for repeated failures.
- **Found:** the history already keeps the result of each run and its note, and marks a row that was cut.
- **Used again:** that history, its marks and the existing form of a note.

### Constitution check

One completed run on 31 December 2026 at 15:23 Pacific, 113 standards, 5 possible points. One changed the text, four are kept:

- **One run and one older note (Judgment Within Floors):** kept. Until now a job saw its newest note and nothing else. It sees more now, and a job that needs a longer memory keeps its own file, as before.
- **Five hundred characters (Never Silently Cut the Data):** changed. The paper now says that these are the last words only and that the stored result stays whole in the job's history. The text calls it a record and gives no order to rely on it.
- **A run on another machine (Always a Multi-Machine Entity):** kept. It is as before and named as a limit; this correction takes nothing away.
- **A call for attention inside a note (The Agent Carries the Loop):** kept and named as a limit. A call for attention in the output itself is still sent. A run that says nothing but a note, with the call only inside it, has not been seen. Repeated failures alarm as before.
- **What is measured (Observability):** kept. The week's count shows whether jobs use the note at all, which is what the reports were about. Whether work is repeated is read in two runs of one job after the installation.

### Second-pass review

**Reviewer:** echo-jobs-projects-and-one-source-of-truth, a session that did not write the code, on 31 December 2026. It also wrote these papers; the finished package is read by echo-claude-builder-three.

**Verdict:** PASS on the code

1. A first version looked only at the last finished run, so a skipped or failed run would have hidden a good older note. It was returned. Now the older note stands below, with its date.
2. In the first version a long note at the end could push the result out of the shortened report to a person. Notes are now taken out before the text is shortened, in the chat, in the e-mail and in the stored result.
3. The call for attention is still looked for in the original text. If it stands only inside a note and the run says nothing else, no report goes out. This is named as a limit; no such case has been seen.
4. Old output is quoted and its opening brackets are changed, so it cannot close the record and act as an instruction.
5. Side runs of a job are left out, both as last run and as source of a note.
6. An older test compared two start texts of one job letter for letter and failed in the first full run. It now leaves out only the block with the record, on both sides. If that block had another form, the test would fail and not pass silently.
7. The reviewer ran no tests. The test runs, the type check and the code rules are listed apart.

Tier 1. Runtime file: src/scheduler/JobScheduler.ts and src/scheduler/JobRunHistory.ts. Test file: tests/unit/JobScheduler.test.ts, tests/unit/JobScheduler-email.test.ts and tests/unit/security-preflight-scheduler.test.ts.

- **Harm removed.** A job can leave a note for its next run. It was told so only when an earlier note was there. A job that had never left one never learned that it could, so each run began from nothing and did the same work again.
- **Smallest change.** Every job that a model runs is told how to leave a note. If the last run left none, the next one sees when it ended, how it went and the end of its stored result, marked as a record and not as an instruction.
- **Left out on purpose.** No model writes a summary, no row becomes larger, and jobs that are plain scripts are unchanged. A run whose whole output is a note sends no report, also when a call for attention stands only inside that note. The note is kept for the next run, and repeated failures still raise their alarm.
- **Over-block and under-block.** The start text of a job becomes a little longer: one sentence, and at most five hundred characters of the last result.
- **Failure.** If the history cannot be read, that is as before. If there is no earlier run, only the sentence about notes stands there.
- **Does the server wait?** No request and no model call. The history is read when the job starts, as before.
- **Layer and authority.** No new authority. The text gives information and no permission. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The history of the machine that runs the job is read. A run on another machine is not known here; that is as before.
- **External surfaces.** The report of a job in the chat and by e-mail: notes to the next run are taken out before the text is shortened. No dashboard page changes.
- **Rollback.** Revert the commit. The start text and the reports are as before; stored notes stay readable.
- LIVE: on with the installation

### Seen before

- **Searched:** how the start text of a job is built, the history of runs, the reports to a person by chat and by e-mail, and the alarm for repeated failures.
- **Found:** the history already keeps the result of each run and its note, and marks a row that was cut.
- **Used again:** that history, its marks and the existing form of a note.

### Constitution check

One completed run on 31 December 2026 at 15:23 Pacific, 113 standards, 5 possible points. One changed the text, four are kept:

- **One run and one older note (Judgment Within Floors):** kept. Until now a job saw its newest note and nothing else. It sees more now, and a job that needs a longer memory keeps its own file, as before.
- **Five hundred characters (Never Silently Cut the Data):** changed. The paper now says that these are the last words only and that the stored result stays whole in the job's history. The text calls it a record and gives no order to rely on it.
- **A run on another machine (Always a Multi-Machine Entity):** kept. It is as before and named as a limit; this correction takes nothing away.
- **A call for attention inside a note (The Agent Carries the Loop):** kept and named as a limit. A call for attention in the output itself is still sent. A run that says nothing but a note, with the call only inside it, has not been seen. Repeated failures alarm as before.
- **What is measured (Observability):** kept. The week's count shows whether jobs use the note at all, which is what the reports were about. Whether work is repeated is read in two runs of one job after the installation.

### Framework generality

The text is part of the job's start and names no program, so it is the same whichever program runs the agent's sessions.

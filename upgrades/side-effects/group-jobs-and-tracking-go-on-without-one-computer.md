# Side-Effects Review — Group: Daily jobs and project tracking go on when a computer changes over or sleeps

**Version / slug:** `group-jobs-and-tracking-go-on-without-one-computer`

**Change class:** correction — corrects: observed: A daily job whose time falls into the minutes in which another computer takes over does not run that day, and its notice is read by nobody.; A new start of the list of computers lost what a sleeping computer had said it can read, and the check before project records closed. — surface: the job scheduler and the writing of project records

1. **Harm, one per member:** (1) Daily jobs whose time fell into a short change of the leading computer did not run that day. (2) After a restart the records of tracked projects would stop until a sleeping computer answered again. A temporary exception has hidden this since.
2. **Smallest change:** (1) The list that already makes up jobs bound to one computer takes the others too, after one question to the computer that led before. The question uses the job list each computer already gives. (2) The server saves what a computer last said it can read, with the moment of that answer and the pairing it came under, in the file that already keeps its last contact. Only the check before project records are written reads it.
3. **Left out:** (1) When jobs run normally stays as it is, and so do jobs with a written skip or ask, appointments with one single date, and the rule that only the leading computer starts jobs. A job that comes again within the hour is not made up. (2) The temporary exception stays until a real restart with a sleeping computer was looked at. Whether a computer counts as online, where work goes and what is sent to whom stay as they were.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A daily job is not lost when another computer takes over | group-jobs-and-tracking-go-on-without-one-computer.md | upgrades/side-effects/jobs-and-tracking-go-on-without-one-computer.eli16.md |
| Project tracking goes on after a restart while another computer sleeps | group-jobs-and-tracking-go-on-without-one-computer.md | upgrades/side-effects/jobs-and-tracking-go-on-without-one-computer.eli16.md |

Both members change `src/commands/server.ts` in different places. The first hands the scheduler a way to ask another computer and notes who led before. The second marks a full answer of another computer and changes which view the check of the project records reads. They join without a conflict and neither uses the lines of the other. The joined run tests both on one tree. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both keep work going when one of several computers is away: a daily job at the moment of a change, and project tracking while a computer sleeps, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** The two members meet only in `src/commands/server.ts`, where each changes lines the other does not touch.
- **Which setting removes it?** For the daily job no setting is added. For the sleeping computer no setting is added.

## Side-effects questions

1. **Over-block:** A job is not made up when a computer that could have run it does not answer for half an hour. A person is asked then, as today for every such job. If a changed answer cannot be saved, the whole contact file is removed. After a restart the other computers then have to answer again too.
2. **Under-block:** A computer that ran the job by hand shortly after its time counts as having run it. A computer with an older version cannot say when its jobs ran, and that counts as no answer. If saving and removing both fail and the process restarts before it recovers, an old answer can stay until a full report, another version or pairing, or the end of its 90 days clears it. That it works with a sleeping computer is not yet seen on a running server.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No new right. Only the leading computer starts jobs, as before. No new right. The saved answer gives a computer no work and no data. See docs/signal-vs-authority.md.
5. **Interactions:** The two members meet only in `src/commands/server.ts`, where each changes lines the other does not touch. The note of a takeover gets one more entry, and an older version ignores it. The record of made-up jobs keeps its form. The check of the project records reads the saved answer through a view of its own. Online status and the placing of work keep what they read today.
6. **External surfaces:** Fewer notices about missed jobs. The job list of a computer without jobs has one new entry, and saving a new daily job can answer with one hint; No page, message or setting changes. The local contact file gains one optional entry.
7. **Multi-machine posture:** The computer that takes over asks the one that led before over the signed read that exists. No answer never counts as a no, so the same time does not run twice. Each server keeps only what it heard directly from the others, and nothing new is sent.
8. **Rollback cost:** revert the commit, or one member's files. For the daily job: revert. Nothing stored changes its form, and the additional entry in the note of a takeover is ignored. For the sleeping computer: revert. No stored record has to be changed.

## Framework generality

Jobs belong to the server, and the rule is the same for every program a job runs in. The server checks the same answers whichever engine runs.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the twenty planned cases of 66 fail. With it all 5036 cases of the 356 named files pass, and 8 cases that main itself switches off did not run.
- Without the change exactly the seven planned cases of 62 fail. With it all 32366 cases of the 911 named files pass, and 14 cases that main itself switches off did not run.

## 6b. Operator-surface quality

The daily job has no new page or button. The project list looks the same.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. One missed time is made up once and is written down before it starts. The other computer is asked every minute for at most half an hour. No task is started. A contact brings at most one small write, and a write that failed is tried again at the next contact.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - A daily job is not lost when another computer takes over: 2026-12-28 #5575 "A job bound to one machine runs its missed time once"; 2026-12-24 #5109 "A daily job runs after a restart at its time"; 2026-12-28 #5598 "A job with one date survives a restart".
  - Project tracking goes on after a restart while another computer sleeps: 2026-12-27 #5497 "A sleeping computer keeps its last reported version for everyday answers"; 2026-12-31 #5746 "An agent can take back its own card while another computer sleeps".
- **Differs:** The scheduler already made up jobs bound to one computer. This does the same for the others, after asking. The server kept this answer only in its working memory. Now it stands beside the last contact in the file.

## Constitution check

Checked for each change by 1 January 2027 (one check for the daily job; one check for the sleeping computer), every run completed; every point is answered in the member's record: One completed check for the daily job with five possible points, all answered in the record, One completed check for the sleeping computer with five remarks, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A daily job is not lost when another computer takes over

- **Harm:** One computer of an agent was away for a short while and another took over. Daily jobs whose time fell into those minutes did not run that day. After an ordinary restart the same jobs are made up by themselves. After a takeover a job that says nothing about missed times only raised a notice asking a person to review it. Many daily jobs said nothing about it.
- **Smallest change:** the list that already makes up jobs bound to one computer now also takes the others, after one question to the computer that led before. The question uses the job list each computer already gives; no new route.
- **Left out on purpose:** when jobs run normally, jobs with a written skip or ask, appointments with one single date, and the rule that only the leading computer starts jobs.

### Summary of the change

otherMachineRuns.ts reads the answer of another computer, finds the missed time and says whom to ask. JobScheduler.ts holds one list of missed times and one place that decides about each. LeaseCoordinator.ts and roleFollowRestart.ts keep who led before. StateManager.ts and routes.ts give the last runs without a scheduler. InstallBuiltinJobs.ts and buildPerSlugManifest.ts keep two settings of the owner.

### Decision-point inventory

All are facts, no judgement: does the job come again within the hour, did its own check find nothing to do, who led at the missed time, and did a run start there since.

### 1. Over-block

A job is not made up when a computer that could have run it does not answer for half an hour. A person is asked then, as today for every such job.

### 2. Under-block

A computer that ran the job by hand shortly after its time counts as having run it. A computer with an older version cannot say when its jobs ran; that counts as no answer.

### 3. Level-of-abstraction fit

Simplest sound route: the scheduler decides about missed times already. A separate repair job would itself be lost in a takeover.

### Framework generality

Jobs belong to the server. The rule is the same for every program a job runs in.

### 4. Signal and authority

No new authority. Only the leading computer starts jobs, as before, and asks again whether it leads before each start. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model is asked.

### 5. Interactions

The note of a takeover gets one entry; an older version ignores it. The record of made-up jobs keeps its form. A computer with an older version answers without last runs, and a person is asked. Jobs already bound to one computer behave as before.

### 6. External surfaces

GET /jobs on a computer with an empty job list has one new entry, lastRuns. Saving a new daily job can answer with one hint. No page or button is new, and there are fewer notices of missed jobs.

### 7. Multi-machine posture

This is about several computers of one agent. The computer that takes over asks the one that led before. The answer goes over the signed read between paired computers that exists. Two runs of one time on two computers stay impossible: no answer never counts as a no. On a single computer nothing changes.

### 8. Rollback cost

Revert the commit. Nothing stored changes its form; the additional entry in the takeover note is ignored.

### Conclusion

A daily job is made up when it is certain that it did not run, and a person is asked only when nobody can say. To be looked at after the first takeover with this version on both computers: for each daily job whose time fell into the change, whether it was made up, ran on the other computer, or became a question to a person. Wanted: none lost, none twice; the questions are counted beside it. Recorded as ACT-2802, due 12 January 2027.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A question that is answered closes its notice: by a run, by the answer of the other computer, by the job’s own check, or when the job is switched off.

### Evidence pointers

tests/unit/promotion-catch-up.test.ts, tests/unit/LeaseCoordinator-convergence.test.ts, tests/unit/roleFollowRestart.test.ts, tests/unit/job-launch-review-fixes.test.ts, tests/integration/memory-export-job.test.ts, tests/e2e/takeover-missed-daily-job.test.ts. To be looked at after the first takeover with this version on both computers: for each daily job whose time fell into the change, whether it was made up, ran on the other computer, or became a question to a person. Wanted: none lost, none twice; the questions are counted beside it. Recorded as ACT-2802, due 12 January 2027.

### Seen before

- **Searched:** the missed-job check after a start, the record of made-up jobs, the pool read of jobs, the lead record and earlier changes to them.
- **Found:** the scheduler already makes up a job that is bound to one computer and says run-once: five minutes after the takeover, one after another, written down first. For every other job a fixed value said that nobody can know whether another computer ran it.
- **Used again:** that list, its order and its record; the existing job list of each computer; the note a takeover already leaves.
- **Differs:** a computer without the lead has no scheduler and gave an empty job list. It now adds when each job last ran there.
- **Honest limit:** a time that lies in the gap itself, after one computer stopped and before the next one led, needs an answer from every computer. When one of them sleeps, a person is asked, as before.

### Constitution check

One completed run on the final record on 30 December 2026 at 20:00 Pacific, 113 standards, 5 possible points, answered here:

- **A job that comes again within the hour is left alone (Judgment Within Floors):** this keeps what happens today, when no such job is made up after a takeover. Making them up would start many frequent jobs at once on a computer that has just taken over. A job for which every single time counts can say run-once; that is followed without this limit.
- **A person is asked after half an hour (Judgment Within Floors):** the limit ends the asking, not the job. The question stays open, and a later run or answer of the job closes it. Waiting without an end would leave a missed job that nobody hears about. Before this change the person was asked at once.
- **A start after the missed time counts as the run (Verify the State, Not Its Symbol):** the other computer keeps the time of the last start and its result. A failed start is reported there as a failed job; this change does not repeat it. Making it up here as well could do the same work twice, which is the greater harm. The limit stands in this record.
- **A person is asked when a computer runs an older version (Self-Unblock Before Escalating):** the computer is asked thirty times first. An older version cannot say when its jobs ran, and there is no other safe source. The case ends by itself when every computer has this version.
- **The look after the first takeover (Close the Loop):** right. It is now recorded as ACT-2802 with a day, and closes with the date and the numbers.

### Second-pass review

**Reviewer:** Small Failures, a session that did not write the change, on 30 December 2026. The meaning was read by Jobs and Projects, also a non-author.

**Verdict:** PASS on the code

1. The code reader read all thirteen source files of the first complete head and followed the order of writing: the question stands in the record before anybody is asked, the request before the start, and the lead is asked for again after the wait.
2. Two ways to a second run were found in that head, and both are closed in the head that is sealed here. When the lead moved to a third computer and back before a job’s turn, only the first computer was asked; now all are. When the computer before took the lead within a minute of the missed time, a small difference between two clocks could point to the wrong one; now all are asked. Each has a case.
3. One way to a lost run was found and closed: that a job ran on another computer had blocked the made-up run of a later day too. It now counts for its own time only, with a case.
4. The meaning reader asked that a job whose own check found nothing to do at its time is not called missed. That is in, with a case. The same reader went through the enabled jobs with a written skip and found none that is harmed.
5. Known limits, named in this record: a time in the gap itself, when one computer sleeps, still becomes a question to a person. A computer with an older version cannot say when its jobs ran.
6. Both readers compared the last difference line by line and ran nothing themselves; afterwards the change was moved to newer bases with the same source lines, the last time on 1 January 2027, and one case was added, for a lead that moves while the others are being asked; the test runs are listed apart. Machine Stewardship wrote the change, these papers and the package; the code reader also reads the package.

Tier 1. Runtime file: src/scheduler/JobScheduler.ts, src/scheduler/otherMachineRuns.ts, src/scheduler/PromotionCatchUpStore.ts, src/scheduler/InstallBuiltinJobs.ts, src/scheduler/buildPerSlugManifest.ts, src/core/LeaseCoordinator.ts, src/core/MultiMachineCoordinator.ts, src/core/StateManager.ts, src/core/roleFollowRestart.ts, src/core/jobMeshAwareness.ts, src/core/types.ts, src/commands/server.ts, src/server/routes.ts. Test file: tests/unit/promotion-catch-up.test.ts, tests/unit/LeaseCoordinator-convergence.test.ts, tests/unit/roleFollowRestart.test.ts, tests/unit/job-launch-review-fixes.test.ts, tests/integration/memory-export-job.test.ts, tests/e2e/takeover-missed-daily-job.test.ts.

- **Harm removed.** One computer of an agent was away for a short while and another took over. Daily jobs whose time fell into those minutes did not run that day. After an ordinary restart the same jobs are made up by themselves. After a takeover a job that says nothing about missed times only raised a notice asking a person to review it. Many daily jobs said nothing about it.
- **Smallest change.** The list that already makes up jobs bound to one computer now also takes the others, after one question to the computer that led before. The question uses the job list each computer already gives; no new route.
- **Left out on purpose.** When jobs run normally, jobs with a written skip or ask, appointments with one single date, and the rule that only the leading computer starts jobs.
- **Over-block and under-block.** Nothing is refused that ran before.
- **Failure.** Before anybody is asked, the question is written into the record. A restart in between leaves the question and never a run nobody checked. A record that cannot be read starts nothing. A job state that cannot be read counts as "it may have run".
- **Does the server wait?** A made-up job starts about five minutes after the takeover, so that the new leader can settle, and each one waits for the one before, thirty minutes at most.
- **Layer and authority.** No new authority. Only the leading computer starts jobs, as before, and asks again whether it leads before each start. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is about several computers of one agent. The computer that takes over asks the one that led before. The answer goes over the signed read between paired computers that exists. Two runs of one time on two computers stay impossible: no answer never counts as a no. On a single computer nothing changes.
- **External surfaces.** GET /jobs on a computer with an empty job list has one new entry, lastRuns. Saving a new daily job can answer with one hint. No page or button is new, and there are fewer notices of missed jobs.
- **Rollback.** Revert the commit. Nothing stored changes its form; the additional entry in the takeover note is ignored.
- LIVE: on with the installation

### Seen before

- **Searched:** the missed-job check after a start, the record of made-up jobs, the pool read of jobs, the lead record and earlier changes to them.
- **Found:** the scheduler already makes up a job that is bound to one computer and says run-once: five minutes after the takeover, one after another, written down first. For every other job a fixed value said that nobody can know whether another computer ran it.
- **Used again:** that list, its order and its record; the existing job list of each computer; the note a takeover already leaves.
- **Differs:** a computer without the lead has no scheduler and gave an empty job list. It now adds when each job last ran there.
- **Honest limit:** a time that lies in the gap itself, after one computer stopped and before the next one led, needs an answer from every computer. When one of them sleeps, a person is asked, as before.

### Constitution check

One completed run on the final record on 30 December 2026 at 20:00 Pacific, 113 standards, 5 possible points, answered here:

- **A job that comes again within the hour is left alone (Judgment Within Floors):** this keeps what happens today, when no such job is made up after a takeover. Making them up would start many frequent jobs at once on a computer that has just taken over. A job for which every single time counts can say run-once; that is followed without this limit.
- **A person is asked after half an hour (Judgment Within Floors):** the limit ends the asking, not the job. The question stays open, and a later run or answer of the job closes it. Waiting without an end would leave a missed job that nobody hears about. Before this change the person was asked at once.
- **A start after the missed time counts as the run (Verify the State, Not Its Symbol):** the other computer keeps the time of the last start and its result. A failed start is reported there as a failed job; this change does not repeat it. Making it up here as well could do the same work twice, which is the greater harm. The limit stands in this record.
- **A person is asked when a computer runs an older version (Self-Unblock Before Escalating):** the computer is asked thirty times first. An older version cannot say when its jobs ran, and there is no other safe source. The case ends by itself when every computer has this version.
- **The look after the first takeover (Close the Loop):** right. It is now recorded as ACT-2802 with a day, and closes with the date and the numbers.

### Framework generality

Jobs belong to the server. The rule is the same for every program a job runs in.

## Member: Project tracking goes on after a restart while another computer sleeps

- **Harm:** After a restart the server no longer knew what a sleeping computer had said it can read, so the records of tracked projects would stop until that computer answered again; a temporary exception has hidden this since.
- **Smallest change:** The server saves what a computer last said it can read, together with the moment of that answer and the pairing it came under, in the file that already keeps its last contact. Only the check before project records are written reads it.
- **Left out on purpose:** The temporary exception stays where it is. It is taken away only after a real restart with a sleeping computer was looked at. Whether a computer counts as online, where work goes and what is sent to whom stay as they were.

### Summary of the change

A full answer of another computer is marked as such, also when it names nothing. The list of machines keeps the answer in the existing contact file and hands it only to the check of the project records.

### Decision-point inventory

The answer must belong to the present pairing and be no older than 90 days; an answer from the future does not count. Another version without a list clears it, and so does a full answer that leaves the list out.

### 1. Over-block

If a changed answer cannot be saved, the whole contact file is removed. After a restart the other computers then have to answer again too.

### 2. Under-block

One limit stays: if saving AND removing both fail and the process restarts before recovery, the old positive can survive even a light contact of the same version; only a full report, another version or pairing, or the end of the original 90 days clears it. It needs two failures of the disk and a restart in between.

### 3. Level-of-abstraction fit

Simplest sound route: The registry sees the original reply before the live view fills in missing fields. It can distinguish a full reply from a brief check-in there.

### Framework generality

The server checks the same reports whichever agent framework is running.

### 4. Signal and authority

The report supplies evidence for the existing Project Momentum checks. It gives no permission to assign work or send data to the computer. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Project Momentum reads the saved flags through its own view. Online status, work placement and the choice of where to send records keep their existing inputs.

### 6. External surfaces

The local file for direct contacts gains an optional reader report. No route, setting or screen changes.

### 7. Multi-machine posture

machine-local BY DESIGN: each server keeps only what it heard directly from the others. What a third computer tells about them does not count. This change sends nothing new.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The code is ready to be released. That tracking really goes on with a sleeping computer is not yet seen on a running server: while the exception is active, an open check proves nothing, so the kept answer itself must be read there after a restart. Seven cases fail on the old source, each on a comparison, and pass with the change. One of them starts the real check with a new list of machines and a new store in the same folder, nine days after the last answer, with no exception set: the check opens, and the computer still counts as offline. Another pairing, a missing pairing and a withdrawn answer close it. Further cases cover the exact end of the 90 days, a light contact, another version, an empty full answer and a save that fails.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new background task starts. An accepted contact can retry a failed save. A successful save clears the retry flag.

### Evidence pointers

tests/e2e/momentum-absent-machine-rollback.test.ts, tests/unit/machine-pool-evidence.test.ts, tests/unit/peer-presence-wiring.test.ts, tests/unit/project-momentum-wiring.test.ts. Seven cases fail on the old source, each on a comparison, and pass with the change. One of them starts the real check with a new list of machines and a new store in the same folder, nine days after the last answer, with no exception set: the check opens, and the computer still counts as offline. Another pairing, a missing pairing and a withdrawn answer close it. Further cases cover the exact end of the 90 days, a light contact, another version, an empty full answer and a save that fails.

### Seen before

The fault was found in the source and repeated in a test: the server kept this answer only in its working memory. Since then a temporary exception leaves a sleeping computer out of the check, so that project tracking does not stop.

### Constitution check

The check was run once, on 1 January 2027 at 07:41 Pacific, and it completed: 113 standards, five remarks.

The end after 90 days: kept. It refuses no computer. A computer that comes back after 91 days is awake, gives a new full answer and counts again at once. The end only concerns one that has slept the whole time; the contact file has kept its entries for that long before this change too.

An old answer that survives two failures of the disk: kept, and the paper names it. Saving and removing must both fail, and the server must restart before the next successful save. The reader of Project Momentum read this path and accepted the limit.

Saving again at every contact: kept. A contact brings at most one small write, as before this change for the version. There is no loop of its own, and the running server uses the right answer all the time.

Ready without a look at a running server: the paper says plainly that this was not seen yet, and nobody is told before that it works.

The exception without a recorded end: changed. The look after a real restart with a sleeping computer, and the end of the exception behind it, are now a recorded order with a day and an owner.

### Second-pass review

**Reviewer:** Project Momentum (non-author)

**Verdict:** PASS, 1 January 2027.

The reviewer read the whole change on its present base: the source, the tests, the version gate in the design page and these papers. The reviewer ran no tests. The limit after two failures of the disk is described correctly and was accepted.

One sentence in the plain version of the design page promised too much, because a failed save can still leave no report. It was softened as the reviewer asked. The source did not change after the reading.

For the look at a running server the reviewer asks to compare the kept answer, its time and the pairing before and after a real restart while the other computer sleeps. An open check alone proves nothing, and the sleeping computer must still show as offline.

Tier 1. Runtime file: src/commands/server.ts, src/core/MachineEvidenceStore.ts, src/core/MachinePoolRegistry.ts, docs/specs/project-momentum-s12-states.md, docs/specs/project-momentum-s12-states.eli16.md. Test file: tests/e2e/momentum-absent-machine-rollback.test.ts, tests/unit/machine-pool-evidence.test.ts, tests/unit/peer-presence-wiring.test.ts, tests/unit/project-momentum-wiring.test.ts.

- **Harm removed.** After a restart the server no longer knew what a sleeping computer had said it can read, so the records of tracked projects would stop until that computer answered again; a temporary exception has hidden this since.
- **Smallest change.** The server saves what a computer last said it can read, together with the moment of that answer and the pairing it came under, in the file that already keeps its last contact. Only the check before project records are written reads it.
- **Left out on purpose.** The temporary exception stays where it is. It is taken away only after a real restart with a sleeping computer was looked at. Whether a computer counts as online, where work goes and what is sent to whom stay as they were.
- **Over-block and under-block.** A computer that so far gave only its version still has to answer once in full. An answer repeated within the same minute is not saved again, so after a restart its 90 days can end up to a minute early.
- **Failure.** If a changed answer cannot be saved, the running server uses the new answer, removes the old file and saves again at the next contact. One limit stays: if saving AND removing both fail and the process restarts before recovery, the old positive can survive even a light contact of the same version; only a full report, another version or pairing, or the end of the original 90 days clears it.
- **Does the server wait?** There is no new polling interval. Without a valid report or applicable exception, a required record can wait for a full reply.
- **Layer and authority.** The report supplies evidence for the existing Project Momentum checks. It gives no permission to assign work or send data to the computer. See docs/signal-vs-authority.md.
- **Multi-machine posture.** machine-local BY DESIGN: each server keeps only what it heard directly from the others. What a third computer tells about them does not count. This change sends nothing new.
- **External surfaces.** The local file for direct contacts gains an optional reader report. No route, setting or screen changes.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation. Afterwards the kept answer of a sleeping computer is read after a real restart; only then is the temporary exception taken away.

### Seen before

The fault was found in the source and repeated in a test: the server kept this answer only in its working memory. Since then a temporary exception leaves a sleeping computer out of the check, so that project tracking does not stop.

### Constitution check

The check was run once, on 1 January 2027 at 07:41 Pacific, and it completed: 113 standards, five remarks.

The end after 90 days: kept. It refuses no computer. A computer that comes back after 91 days is awake, gives a new full answer and counts again at once. The end only concerns one that has slept the whole time; the contact file has kept its entries for that long before this change too.

An old answer that survives two failures of the disk: kept, and the paper names it. Saving and removing must both fail, and the server must restart before the next successful save. The reader of Project Momentum read this path and accepted the limit.

Saving again at every contact: kept. A contact brings at most one small write, as before this change for the version. There is no loop of its own, and the running server uses the right answer all the time.

Ready without a look at a running server: the paper says plainly that this was not seen yet, and nobody is told before that it works.

The exception without a recorded end: changed. The look after a real restart with a sleeping computer, and the end of the exception behind it, are now a recorded order with a day and an owner.

### Framework generality

The server checks the same reports whichever agent framework is running.

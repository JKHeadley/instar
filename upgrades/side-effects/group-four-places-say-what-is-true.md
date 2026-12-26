# Side-Effects Review — Group: a reminder, an abilities list, a restart and a health report say what is true

**Version / slug:** `group-four-places-say-what-is-true`

**Change class:** correction — corrects: observed: a short session was told it had dismissed hundreds of scope checks because the count was shared across sessions; the abilities list named storing, linking and replacing memories but did not name the existing way to remove one; a January job that had never run was started in December as a missed one; reported on 18 December 2026, and shown again on 25 December with made-up stores: after a job had finished well, the health report still said for up to 30 minutes that it "remains failed" — surface: src/core/PostUpdateMigrator.ts and src/server/CapabilityIndex.ts and src/scheduler/JobScheduler.ts and src/scheduler/JobScheduler.ts

1. **Harm, one per member:** (1) On 21 December 2026 a short session was told that it had dismissed hundreds of scope checks. The count included reminders that were shown to other sessions. (2) On 23 December 2026 at 12:01 UTC a memory maintenance run could not find a listed way to delete an entry, although the operation already existed. The entry was still missing on 25 December. (3) On 25 December 2026 a job meant only for the mornings of 2 to 8 January, created the day before, was started as a missed one, although none of its dates had come. The same answer named 2 January as its next date. (4) When a scheduled job fails and the message about it cannot be delivered, the health report lists the job as failed. After the next good run it went on saying "remains failed" for up to 30 minutes. Reported on 18 December 2026 and shown again on 25 December with the real methods and made-up stores.
2. **Smallest change:** (1) The sentence that tells a session how many checks it has dismissed is gone; the general warning after it stays. (2) One sentence in the abilities list, beside the replacement entry: it names the existing way to delete and says that the memory and its links go for good. (3) The test of the age stays; the timetable of the job is also asked when its first run was due, and while that date is ahead the job is left alone. (4) When a job has really finished well, its entry in the health report is marked as over, at the three places where a success is recorded.
3. **Left out:** (1) The reminder still interrupts at the same point and asks the same questions, and the counting stays as it is. One look at the installed reminder is owed after an installation. (2) The deletion itself, its permissions, the retention rules and the maintenance run are unchanged. One look at the real abilities answer after an installation is owed. (3) Jobs that ran before, repeated tries, the order of missed jobs and the test of the age stay as they are. (4) When alerts are sent, repeated or dropped, entries of other jobs and the history stay as they are. A start, a skip, a wait for a free place and a check that found no work close nothing. One real health report after a recovery is owed after an installation.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| One sentence goes; the general warning, the threshold and the counting stay | group-four-places-say-what-is-true.md | upgrades/side-effects/four-places-say-what-is-true.eli16.md |
| One sentence beside the existing replacement entry; the operation itself is unchanged | group-four-places-say-what-is-true.md | upgrades/side-effects/four-places-say-what-is-true.eli16.md |
| The timetable is asked when the first run was due; jobs that really missed it are still caught up | group-four-places-say-what-is-true.md | upgrades/side-effects/four-places-say-what-is-true.eli16.md |
| Its entry in the health report is marked as over at the three places where a success is recorded | group-four-places-say-what-is-true.md | upgrades/side-effects/four-places-say-what-is-true.eli16.md |

Two members change src/scheduler/JobScheduler.ts, in different functions (the search for missed jobs after a restart, and the closing of an entry when a job has finished well); git joins them without a conflict. All other files belong to one member each. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A job whose timetable names no date at all is not started as a missed one.
2. **Under-block:** A session that really dismissed many checks is no longer told a number, only the general warning. An agent that does not read the abilities list still does not learn of the operation. A job whose first date has passed is caught up as before, also if nobody wants it any more. A job that fails again right after a good run is listed again only when its next message cannot be delivered.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members: they share src/scheduler/JobScheduler.ts, but no function. The threshold still uses the shared count, so a session may see the general warning early, as before. Only the list gains a sentence; the operation and its permissions are not touched. Only the start after a restart asks this question; the timers themselves and repeated tries are not touched. Only the entry of that one job is closed; an error while closing it is written to the log and does not turn a good run into a failed one.
6. **External surfaces:** The reminder an agent reads is one sentence shorter; The abilities answer has one line more; None beyond the job that stays quiet until its date; The list of problems in the health report is one line shorter after a recovery.
7. **Multi-machine posture:** machine-local by design: the reminder, the abilities list and the health report speak of the machine they run on, and a job is caught up by the machine that runs it.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

No difference: the scope reminder, the abilities list, the start after a restart and the health report are the same for an agent on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added; after a restart a job that never ran waits while its first date is still ahead.

## Tests

- The scope reminder: the old code fails exactly the one new case of 6; with the change, joined with main, 15729 unit, 17 integration and 16 end-to-end cases of 81 files pass, none skipped.
- The abilities list: the old code fails exactly the one new case of 11; with the change, joined with main, 664 unit, 40 integration and 113 end-to-end cases pass, none skipped.
- The future job: the old code fails exactly the one new case of 6; with the change, joined with main, 1035 unit, 113 integration and 166 end-to-end cases of 107 files pass; three cases are switched off in main itself.
- The recovered job: the old code fails exactly the five new cases of 33; with the change, joined with main, 1093 unit, 113 integration and 166 end-to-end cases of 109 files pass; three cases are switched off in main itself.

## 6b. Operator-surface quality

One line in the abilities list is new, one sentence of the reminder is gone, and a recovered job leaves the health report at once. No new button.

## 6c. Delight the user

A reminder no longer says something untrue, a job starts on its own date, and a recovered job is not called failed.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The reminder keeps its limits and its counting, and missed jobs keep their order and their repeated tries.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all four runs completed; every point is answered in the member's record: one for the scope reminder, 112 standards, two possible points that are answered in its record, one for the abilities list, 112 standards, one possible point that is answered in its record, one for the future job, 112 standards, two possible points that are answered in its record, one for the recovered job, 112 standards, two possible points that are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The scope reminder no longer blames one session for a shared count

- **Harm:** On 21 December 2026, a short work session received a warning saying it had dismissed hundreds of scope checks. The count included reminders shown to other sessions.
- **Smallest change:** Remove the sentence that tells a session how many checks it has dismissed. Keep the general warning that follows it.
- **Left out on purpose:** The reminder still interrupts work at the same point and asks the agent to review the task. The way the system counts actions and reminders stays the same.

### Summary of the change

In getScopeCoherenceCheckpointHook, remove only the personal dismissal count from the escalation text and explain why the count is shared. Preserve the dismissed >= 3 condition, the warning, the block decision and the saved increment.

### Decision-point inventory

The agent still sees the action count for its own session. The shared count still controls when the extra warning appears.

### 1. Over-block

Removing the accusation changes no decision about when to interrupt a session. The same exemptions still apply.

### 2. Under-block

The reminder still asks the agent to review the task, and repeated reminders still bring up the stronger warning.

### 3. Level-of-abstraction fit

Simplest sound route: The change affects the wording of a built-in reminder installed during setup and refreshed during updates. It grants no new access.

### Framework generality

The reminder helps an agent pause and check that the work still matches the request. It can do that without claiming to know how the agent answered earlier reminders.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The agent can still read the relevant documents, confirm the scope of the task or review the broader context before continuing.

### 6. External surfaces

The agent sees the shorter message when it tries to finish work and the scope check asks it to pause.

### 7. Multi-machine posture

The correction applies wherever the built-in reminder is installed. It requires no machine names, account details or changes to saved records.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The reminder keeps the useful guidance and stops assigning a shared history to one session. A short session received a warning about hundreds of dismissals on 21 December 2026. A separate example uses a session with 20 actions and a shared count of 454 to show how those numbers can differ.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. New installations and updates use the same corrected reminder. Existing counts stay in place and need no conversion.

### Evidence pointers

tests/unit/scope-coherence-reentry.test.ts. A short session received a warning about hundreds of dismissals on 21 December 2026. A separate example uses a session with 20 actions and a shared count of 454 to show how those numbers can differ.

### Seen before

- **Searched:** I followed the reminder from installation and updates to the point where it reads the counts and writes the message.
- **Found:** Each session has its own action count. All sessions share the reminder count, which goes up when a reminder appears.
- **Changed:** I removed the sentence that treated that shared count as one session's history of dismissals.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Should the reminder stop work at all?** That is a fair question about the reminder itself, which has worked this way for a long time. This change neither adds the stop nor widens it. It takes one untrue sentence out of its text. A session that is stopped can go on as soon as it has looked at its task once.
- **Is this the simplest way?** Yes. One sentence goes, nothing is added. Counting reminders for every session would also have made the number true, but it needs new saved data for a sentence nobody needs. The start, the end and the limits of the reminder are the ones it had: a minimum age, a minimum number of actions, a pause between two reminders, and no second stop in a row.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that gave the order and named the sentence. It changed nothing in the code. The package reader reads the change independently.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. Only the personal sentence is gone. The general sentence stands word for word as before, at the same threshold of three.
2. The decision, the pause between two reminders, the depth of each session, the minimum age and the exemptions were not touched.
3. The shared count is still read, raised by one and saved as before. The first new case checks the saved number.
4. The script is always written anew by an update, so agents that exist already receive it.
5. No test asserted the old sentence; both lists of texts that tests read from this file were searched.

Tier 1. Runtime file: src/core/PostUpdateMigrator.ts. Test file: tests/unit/scope-coherence-reentry.test.ts.

- **Harm removed.** On 21 December 2026, a short work session received a warning saying it had dismissed hundreds of scope checks. The count included reminders shown to other sessions.
- **Smallest change.** Remove the sentence that tells a session how many checks it has dismissed. Keep the general warning that follows it.
- **Left out on purpose.** The reminder still interrupts work at the same point and asks the agent to review the task. The way the system counts actions and reminders stays the same.
- **Over-block and under-block.** The removed sentence could make a session sound as though it had repeatedly ignored advice, even if it had never done so.
- **Failure.** A session that meets the conditions for a reminder still has to pause and review its work. The general warning remains in place.
- **Does the server wait?** The minimum session age and the pause between reminders in the same project folder stay the same.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The correction applies wherever the built-in reminder is installed. It requires no machine names, account details or changes to saved records.
- **External surfaces.** The agent sees the shorter message when it tries to finish work and the scope check asks it to pause.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** I followed the reminder from installation and updates to the point where it reads the counts and writes the message.
- **Found:** Each session has its own action count. All sessions share the reminder count, which goes up when a reminder appears.
- **Changed:** I removed the sentence that treated that shared count as one session's history of dismissals.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Should the reminder stop work at all?** That is a fair question about the reminder itself, which has worked this way for a long time. This change neither adds the stop nor widens it. It takes one untrue sentence out of its text. A session that is stopped can go on as soon as it has looked at its task once.
- **Is this the simplest way?** Yes. One sentence goes, nothing is added. Counting reminders for every session would also have made the number true, but it needs new saved data for a sentence nobody needs. The start, the end and the limits of the reminder are the ones it had: a minimum age, a minimum number of actions, a pause between two reminders, and no second stop in a row.

### Framework generality

The reminder helps an agent pause and check that the work still matches the request. It can do that without claiming to know how the agent answered earlier reminders.

## Member: The abilities list names how a stored memory is removed

- **Harm:** On 23 December 2026 at 12:01 UTC, a memory maintenance run could not find a listed way to delete an entry because the abilities answer omitted that existing operation. The omission was still present on 25 December.
- **Smallest change:** Add one sentence to the semantic abilities list beside the existing replacement operation. It names the existing deletion route and says that it removes the memory and its links for good.
- **Left out on purpose:** The deletion route, its permissions, retention rules and maintenance run are unchanged. The replacement entry and every other ability remain as they were.

### Summary of the change

CapabilityIndex adds one semantic endpoint sentence for DELETE /semantic/forget/:id, matching SemanticMemory.forget's removal of the entity, its edges and its vector entry.

### Decision-point inventory

The registry names an existing deletion route and leaves the route, permissions, retention and maintenance behavior unchanged.

### 1. Over-block

The capabilities answer no longer hides the existing way to remove a memory.

### 2. Under-block

The deletion operation itself remains governed by its existing route and permissions.

### 3. Level-of-abstraction fit

Simplest sound route: Only the semantic capability list and its registry test change.

### Framework generality

The abilities answer now tells an agent how to remove a stored memory when that is the task at hand.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The new case reads the real semantic entry and checks that supersede remains listed beside deletion.

### 6. External surfaces

The agent reading the capabilities answer sees the deletion route beside the replacement route.

### 7. Multi-machine posture

Each machine builds its own capability answer from the same source list. This change adds the deletion sentence to that local answer. No person, machine, path or credential is named.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

An agent can choose deletion or replacement from the capabilities answer without guessing at an omitted operation. The omission was reported at 12:01 UTC on 23 December 2026 and was still visible in the live capability answer on 25 December. The route itself already existed.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A later capability read continues to return the same sentence because it is part of the static registry entry.

### Evidence pointers

tests/unit/CapabilityIndex.test.ts. The omission was reported at 12:01 UTC on 23 December 2026 and was still visible in the live capability answer on 25 December. The route itself already existed.

### Seen before

- **Searched:** I read the semantic capability entry, the existing memory deletion implementation and the unit registry test.
- **Found:** the list named remembering, linking and superseding, but omitted the existing deletion route.
- **Changed:** one capability-list sentence and one registry case now name that deletion operation.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Should this list be made from the program itself instead of by hand?** The point is fair, and it is about the list as a whole, which has been written by hand since it exists. Each entry also says in words what an address does and when to choose another one; that part cannot be read off the program. This change puts one missing line right for a run that needed it. Making the whole list by machine would be a change of its own, with its own proof.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that gave the order and named the place. It changed nothing in the code. The package reader reads the change independently.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. One line is added to the list of what an agent can do. The address it names has been in the program before; it only was not listed.
2. The line says that the memory is gone for good, and names the gentler way, replacing it, right beside it.
3. No address, no permission and no maintenance of memories is touched. Nothing is deleted by this change.
4. The new case sits beside the older ones and reads the real list.
5. The first version of the new case had one closing bracket too many, so its test file did not load and that run tested nothing. This reading had missed it. The bracket is gone, both heads were made again, and every changed file loads.
6. The strict type check names three messages in this test file, in lines this change does not touch. The base has the same three, and the test runner loads the file with them. The package step now compares with the base instead of asking for none.

Tier 1. Runtime file: src/server/CapabilityIndex.ts. Test file: tests/unit/CapabilityIndex.test.ts.

- **Harm removed.** On 23 December 2026 at 12:01 UTC, a memory maintenance run could not find a listed way to delete an entry because the abilities answer omitted that existing operation. The omission was still present on 25 December.
- **Smallest change.** Add one sentence to the semantic abilities list beside the existing replacement operation. It names the existing deletion route and says that it removes the memory and its links for good.
- **Left out on purpose.** The deletion route, its permissions, retention rules and maintenance run are unchanged. The replacement entry and every other ability remain as they were.
- **Over-block and under-block.** An agent can now discover the existing operation for removing a stored memory.
- **Failure.** This change does not delete anything and does not alter who may delete, how long memories are retained or how the maintenance run behaves.
- **Does the server wait?** The abilities list is read immediately from its registry. It does not wait for a memory or a maintenance run.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine builds its own capability answer from the same source list. This change adds the deletion sentence to that local answer. No person, machine, path or credential is named.
- **External surfaces.** The agent reading the capabilities answer sees the deletion route beside the replacement route.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** I read the semantic capability entry, the existing memory deletion implementation and the unit registry test.
- **Found:** the list named remembering, linking and superseding, but omitted the existing deletion route.
- **Changed:** one capability-list sentence and one registry case now name that deletion operation.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Should this list be made from the program itself instead of by hand?** The point is fair, and it is about the list as a whole, which has been written by hand since it exists. Each entry also says in words what an address does and when to choose another one; that part cannot be read off the program. This change puts one missing line right for a run that needed it. Making the whole list by machine would be a change of its own, with its own proof.

### Framework generality

The abilities answer now tells an agent how to remove a stored memory when that is the task at hand.

## Member: A job whose first date is still ahead is not started as a missed one

- **Harm:** On 25 December 2026 a job meant only for the mornings of 2 to 8 January, created the day before, was started as a missed one, although none of its dates had come. The same answer named 2 January as its next date.
- **Smallest change:** Keep the test of its age, and also ask the timetable of the job when its first run was due. If that date is still ahead, leave the job alone.
- **Left out on purpose:** Jobs whose first date has passed are still caught up. Jobs that ran before, repeated tries, the order of missed jobs and the test of age stay as they are.

### Summary of the change

JobScheduler.checkMissedJobs now checks task.nextRun(new Date(firstSeen)) after the existing age check. Future or absent first due times are skipped, while genuine overdue jobs still catch up.

### Decision-point inventory

The age guard remains, and the timer supplies the missing calendar-date boundary for never-run jobs.

### 1. Over-block

A job scheduled for a future calendar window is not started early after restart.

### 2. Under-block

A daily job or January job whose first due time has passed still starts through the existing catch-up path once it has outlived one full interval.

### 3. Level-of-abstraction fit

Simplest sound route: Only the never-run branch gains the first-due check. Last-run jobs and retries use the existing logic.

### Framework generality

The scheduler now waits for a future job date instead of treating an old registration as proof that the job was due.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The three new cases use the same scheduler helpers and a Date-only fake clock. No job program is started.

### 6. External surfaces

The owner of a job with later dates sees it start on its first date and not before.

### 7. Multi-machine posture

The scheduler on each machine decides this for itself, from its own record of when it first saw a job and from its own clock. Nothing is sent to another machine.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A job that has been known for a while is no longer mistaken for one that missed its first date. The report of 25 December 2026 names a job with the timetable 0 10 2-8 1 *, created on 24 December and never run, which was started on 25 December with the reason "missed".

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The fake Date is restored after each case, so later tests keep their normal clock.

### Evidence pointers

tests/unit/job-scheduler-never-run-future-job.test.ts. The report of 25 December 2026 names a job with the timetable 0 10 2-8 1 *, created on 24 December and never run, which was started on 25 December with the reason "missed".

### Seen before

- **Searched:** I followed the search for missed jobs at the start of the scheduler and the timer that knows the dates of a job.
- **Found:** for a job that never ran, the search looked only at how long the job has been known. A January job known for more than a day therefore looked missed in December.
- **Changed:** the search now also asks when the first run after that day was due, and leaves the job alone while that date is ahead.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Is a job that missed its first date by a few hours caught up too late?** The older test of age decides that, and it is not changed here: a job is caught up only once it has been known for longer than the time between two of its runs. For a daily job that means that its next ordinary run comes within a day in any case. No report names a harm from it. This change makes the search start fewer jobs, never more; loosening the older test would start jobs that wait today and would be a change of its own.
- **Can two machines disagree about the same job?** The record of when a job was first seen was kept per machine before this change, and the older test already read it. The second question makes a disagreement smaller: every machine that saw the job before its first date now finds the same first date in the same timetable. Which machine runs jobs at all is decided elsewhere and is not touched.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that gave the order and named the place. It changed nothing in the code. The package reader reads the change independently.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. Only the branch for a job that never ran has a new question: when was its first run due? The age test in front of it stays.
2. The answer comes from the job's own timer, the same way the branch for jobs with a last run already asks it.
3. A job without a recorded first sighting is still skipped, retries come first as before, and the order of missed jobs is the same.
4. The first version of the test had replaced three older cases. They are back word for word, and the new ones stand behind them.
5. The made-up date is put back after every case, so no other test sees it.

Tier 1. Runtime file: src/scheduler/JobScheduler.ts. Test file: tests/unit/job-scheduler-never-run-future-job.test.ts.

- **Harm removed.** On 25 December 2026 a job meant only for the mornings of 2 to 8 January, created the day before, was started as a missed one, although none of its dates had come. The same answer named 2 January as its next date.
- **Smallest change.** Keep the test of its age, and also ask the timetable of the job when its first run was due. If that date is still ahead, leave the job alone.
- **Left out on purpose.** Jobs whose first date has passed are still caught up. Jobs that ran before, repeated tries, the order of missed jobs and the test of age stay as they are.
- **Over-block and under-block.** A job with dates in a later month is no longer started merely because it has been known for a day.
- **Failure.** If the timetable names no first date, the job is not caught up at the start; its ordinary timer stays in place. A first date that has passed is still caught up once the job has been known for longer than the time between two runs, as before.
- **Does the server wait?** The scheduler does not wait or sleep. It makes one timer query before deciding whether a never-run job is eligible for catch-up.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The scheduler on each machine decides this for itself, from its own record of when it first saw a job and from its own clock. Nothing is sent to another machine.
- **External surfaces.** The owner of a job with later dates sees it start on its first date and not before.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** I followed the search for missed jobs at the start of the scheduler and the timer that knows the dates of a job.
- **Found:** for a job that never ran, the search looked only at how long the job has been known. A January job known for more than a day therefore looked missed in December.
- **Changed:** the search now also asks when the first run after that day was due, and leaves the job alone while that date is ahead.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Is a job that missed its first date by a few hours caught up too late?** The older test of age decides that, and it is not changed here: a job is caught up only once it has been known for longer than the time between two of its runs. For a daily job that means that its next ordinary run comes within a day in any case. No report names a harm from it. This change makes the search start fewer jobs, never more; loosening the older test would start jobs that wait today and would be a change of its own.
- **Can two machines disagree about the same job?** The record of when a job was first seen was kept per machine before this change, and the older test already read it. The second question makes a disagreement smaller: every machine that saw the job before its first date now finds the same first date in the same timetable. Which machine runs jobs at all is decided elsewhere and is not touched.

### Framework generality

The scheduler now waits for a future job date instead of treating an old registration as proof that the job was due.

## Member: A job that has recovered is no longer reported as failed

- **Harm:** when a scheduled job fails and the message about it cannot be delivered, the health report lists "Job X remains failed and its operator alert remains undelivered". The job then runs and finishes well. The alert is dropped, as it should be, but the health report went on saying "remains failed" for up to 30 minutes. Reported on 18 December 2026 and shown again on 25 December with the real methods and made-up stores.
- **Smallest change:** when a job has really finished well, its entry in the health report is marked as over. This is one small step at the three places where a success is recorded.
- **Left out on purpose:** when alerts are sent, repeated or dropped, retries and reminders, the notice on the own list, entries of other jobs and other parts, and the history: the entry is marked as over and not deleted. A start, a skip, a wait for a free place and a check that found no work are no success and close nothing.

### Summary of the change

src/scheduler/JobScheduler.ts gets the small private method resolveFailureAlertProblem. It calls resolveFeature of the store behind the health report for the entry of this one job. It is called in three places, each beside noteContinuitySuccess: at the good end of a script job, of a run of the script runner whose history was written, and of a session that neither failed nor skipped. Tier 1.

### Decision-point inventory

None. Whether a job has succeeded is decided as before.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

If an alert is delivered at a later attempt while the job is still failing, the older entry stays until its 30 minutes are over, as before.

### 3. Level-of-abstraction fit

Simplest sound route: the place where a success is recorded, not the place where an alert is dropped, because an alert is also dropped when a job is only started or waits.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The end of a run is recorded in the same place whichever framework ran it.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A late answer to an old attempt to send is already ignored after a recovery; a case shows it. The watch for jobs that stay silent is not touched.

### 6. External surfaces

One entry fewer in the health report after a recovery. No new route, no new setting and no new stored data.

### 7. Multi-machine posture

Machine-local, as before. Each machine reports about the jobs that ran on it. A job that failed on one machine and later succeeds on another leaves the old entry on the first one until its 30 minutes are over, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The health report says that a job remains failed only as long as no good run has been recorded on this machine. On 25 December 2026, on the code before the change with made-up stores: one alert that cannot be delivered, then a success. No alert is pending any more, and the health report still counts the entry. With the change it counts none, and the history keeps the one entry with the time at which it was over.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. The change adds nothing that repeats and nothing that is sent by itself.

### Evidence pointers

tests/unit/job-failure-alert-escalation.test.ts. On 25 December 2026, on the code before the change with made-up stores: one alert that cannot be delivered, then a success. No alert is pending any more, and the health report still counts the entry. With the change it counts none, and the history keeps the one entry with the time at which it was over.

### Seen before

- **Searched:** every place that drops a pending alert or notes a success, the store behind the health report, its other users, the tests, open changes and changes not yet landed in the same file.
- **Found:** the store already has a call that marks the problems of one part as over; the start of the Slack connection uses it. Nobody called it for a job. Five places drop a pending alert, but two of them are no recovery, so the step does not belong there.
- **Differs:** three waiting changes touch other parts of the same file. This one adds lines and removes none.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, two possible points, answered here; the code stays.

- **Verify the State, Not Its Symbol.** This change moves in that direction: until now only the clock ended the entry, now the recorded success of the job does. The two cases named are real, older than this change, and stay as limits in the record. If an alert is delivered at a later attempt while the job still fails, the sentence "remains failed" is still true; only its second half is out of date. If the job succeeds on another machine, this machine has not seen that success and does not claim it. In both cases the entry ends after 30 minutes, as before.
- **Bug-Fix Evidence Bar.** The cases do not call the new step directly. They go through the real ends of a run: the report that a session is complete, the script job with its own call for a subprocess, and the end of the script runner. The failure before it goes through the real attempt to send. Then they ask the same call that the health report itself uses for its list. The behaviour before the change was shown in the same way on the same day. One look at a real health report after a recovery is still owed after installation.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code at 196f5877.

**Verdict:** pass on the code, by reading, on 25 December 2026.

1. The three places with a finished success call the new method. The wait for a free place, the start with a pending result and the check without work do not. No other place records a success.
2. The name is the one the failure path reports, and only that path uses it.
3. A send that fails after the recovery opens nothing, because its attempt is no longer the current one.
4. The method comes after the history is written, and an error in it stays inside. In a script job it would otherwise count as a failure of the job.
5. One limit of the harm: the health report counts such an entry for 30 minutes only, so the wrong "failed" stood for up to 30 minutes after the last notice, not for ever.

Tier 1. Runtime file: src/scheduler/JobScheduler.ts. Test file: tests/unit/job-failure-alert-escalation.test.ts.

- **Harm removed.** When a scheduled job fails and the message about it cannot be delivered, the health report lists "Job X remains failed and its operator alert remains undelivered". The job then runs and finishes well. The alert is dropped, as it should be, but the health report went on saying "remains failed" for up to 30 minutes. Reported on 18 December 2026 and shown again on 25 December with the real methods and made-up stores.
- **Smallest change.** When a job has really finished well, its entry in the health report is marked as over. This is one small step at the three places where a success is recorded.
- **Left out on purpose.** When alerts are sent, repeated or dropped, retries and reminders, the notice on the own list, entries of other jobs and other parts, and the history: the entry is marked as over and not deleted. A start, a skip, a wait for a free place and a check that found no work are no success and close nothing.
- **Over-block and under-block.** If the job fails again after one good run, a new entry is written, as for any new failure.
- **Failure.** If the entry cannot be marked as over, this is written to the log and the job still counts as finished well. The entry then goes after 30 minutes, as before.
- **Does the server wait?** None. The step looks through a short list in memory once for each job that finished well.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Machine-local, as before. Each machine reports about the jobs that ran on it. A job that failed on one machine and later succeeds on another leaves the old entry on the first one until its 30 minutes are over, as before.
- **External surfaces.** One entry fewer in the health report after a recovery. No new route, no new setting and no new stored data.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** every place that drops a pending alert or notes a success, the store behind the health report, its other users, the tests, open changes and changes not yet landed in the same file.
- **Found:** the store already has a call that marks the problems of one part as over; the start of the Slack connection uses it. Nobody called it for a job. Five places drop a pending alert, but two of them are no recovery, so the step does not belong there.
- **Differs:** three waiting changes touch other parts of the same file. This one adds lines and removes none.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, two possible points, answered here; the code stays.

- **Verify the State, Not Its Symbol.** This change moves in that direction: until now only the clock ended the entry, now the recorded success of the job does. The two cases named are real, older than this change, and stay as limits in the record. If an alert is delivered at a later attempt while the job still fails, the sentence "remains failed" is still true; only its second half is out of date. If the job succeeds on another machine, this machine has not seen that success and does not claim it. In both cases the entry ends after 30 minutes, as before.
- **Bug-Fix Evidence Bar.** The cases do not call the new step directly. They go through the real ends of a run: the report that a session is complete, the script job with its own call for a subprocess, and the end of the script runner. The failure before it goes through the real attempt to send. Then they ask the same call that the health report itself uses for its list. The behaviour before the change was shown in the same way on the same day. One look at a real health report after a recovery is still owed after installation.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. The end of a run is recorded in the same place whichever framework ran it.

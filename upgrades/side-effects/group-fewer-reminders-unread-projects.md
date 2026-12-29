# Side-Effects Review — Group: projects are reminded less often, and one that cannot be read is reported

**Version / slug:** `group-fewer-reminders-unread-projects`

**Change class:** correction — corrects: observed: a project got the reminder “no progress” twice within seven minutes, because the first one was left out of the clock while a background task was running; and a tracked project could not be read for hours while its session ran, and nobody was told; each look only noted that it could not check — surface: the reminder to a stalled project and project monitoring

1. **Harm, one per member:** (1) On 28 December 2026 one project was reminded at 15:42:56 and again at 15:49:28 although it worked the whole time, and each reminder cost a full turn. (2) When the agent cannot read a tracked project, it cannot tell whether the project stands still. It noted that for itself and went on, so a project could stay without supervision for hours.
2. **Smallest change:** (1) The shortest distance that already exists between two reminders is now kept in every case. No new setting, no new timer. LIVE: on with the installation. (2) One small record, and one more reason in the pass that already sends letters about projects. No new watcher, timer or setting. LIVE: on with the installation; the letter goes out once projectMomentum.diagnosticsConversationKey names an internal conversation.
3. **Left out:** (1) The first reminder at a stop, the next step right after real progress, the longer distances after several reminders and the weekly limit stay as they are. (2) A computer that gives no answer has its own notice. A project that another computer reads well, and paused or parked projects, bring no letter.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A project is not reminded again within half an hour | group-fewer-reminders-unread-projects.md | upgrades/side-effects/fewer-reminders-unread-projects.eli16.md |
| The agent says when a project cannot be read | group-fewer-reminders-unread-projects.md | upgrades/side-effects/fewer-reminders-unread-projects.eli16.md |

S2268 and S2357 both change src/server/projectMomentumRuntime.ts: S2268 hands over which steps have just become free, S2357 connects the times without a reading and the letter about them. The two places in the file are different ones. The joined run tests both together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both belong to how the agent looks after its projects: when it pushes one, and what it does when it cannot see one, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** A project that cannot be read gets no reminder; the letter about it goes to the internal conversation and starts no reminder clock.
- **Which setting removes it?** For the reminder a revert does. For the unreadable project a revert does; the recipient is the setting that exists.

## Side-effects questions

1. **Over-block:** A second reminder is held back for half an hour, unless the project has moved on or something it waited for is there. A project may be found unreadable while it moves well; the letter then costs one look by the internal conversation.
2. **Under-block:** A reminder that was refused does not start the time; only one that was delivered does. A project that cannot be read for less than 30 minutes brings no letter.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** It holds a reminder back for a limited time and gives no new right. The letter asks for a diagnosis; it wakes, repairs and approves nothing. See docs/signal-vs-authority.md.
5. **Interactions:** A project that cannot be read gets no reminder; the letter about it goes to the internal conversation and starts no reminder clock. If the shared record cannot be read completely, no reminder goes out, as before. If the state of the project cannot be read, the letter goes out. If no recipient is set, the case stays recorded.
6. **External surfaces:** The reminder to a project, its first line when a wait has ended, and the time of the next reminder on the project page; One more internal letter; no screen, no route and no setting changes.
7. **Multi-machine posture:** The machine that leads decides from the shared record, so another leading machine reckons the same time; an older version drops the one new field. The times stand in a shared record, each computer notes its own looks, and only the one that leads sends the letter.
8. **Rollback cost:** revert the commit, or one member's files. The old distances come back; one extra field in the shared record stays and is not read. The notes stay in the records and are no longer read.

## Framework generality

The reminder is the same for every engine. The looks and the letter are made by the server for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The reminder, joined with main, on 29 December 2026: without the repair but with the new tests exactly the six planned cases of 94 fail. With it all 20409 cases of the 181 named files pass on the MacBook Pro; 13 more are switched off in main itself.
- The unreadable project, joined with main, on 29 December 2026: without the repair but with the new tests exactly the ten planned cases of 155 fail. With it all 2492 cases of the 151 named files pass, on the free machine of GitHub and on Linux; 10 more are switched off in main itself.

## 6b. Operator-surface quality

No page changes for the reminder. No page changes for this part.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The change makes reminders rarer only; the attempts in one standstill stay limited. One letter for one time without a reading; a new one only after somebody read the project.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The shortest distance existed; only its clock now counts every delivery. The looks existed; only a failed one now leads to a letter.

## Constitution check

Checked for each change by 29 December 2026 (one check for the reminder; one check for the unreadable project), every run completed; every point is answered in the member's record: One completed check for the reminder against 113 standards with four points, one repaired in the text and all answered in its record, One completed check for the unreadable project against 113 standards with five possible points, all answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A project is not reminded again within half an hour

- **Harm:** on 28 December 2026 one project was reminded at 15:42:56 and again at 15:49:28 although it worked the whole time, and each reminder cost a full turn. The clock for the next reminder left out a delivery when a background task was running at the time.
- **Smallest change:** the minimum distance that exists is now kept in every case. No new setting, no new timer.
- **Left out on purpose:** the first reminder at a stop, the continuation right after real progress, the longer distances after several reminders, the counting of failures and the weekly limit stay as they are.

### Summary of the change

foldProjectCheckState keeps 30 minutes after every delivered reminder without progress since, also one that a background task excuses from the count of failures. MomentumJudgeService names the steps that a wait really held; the assessment keeps the one that is free now, and that one goes past this distance.

### Decision-point inventory

Whether a second reminder goes out now: 30 minutes since the last delivered one, progress in between, or a wait that has ended.

### 1. Over-block

A project that was reminded, had a background task running and then really stops is reminded again up to 30 minutes after the first time, not earlier.

### 2. Under-block

One reminder right after a turn still goes out when a step is ready. The receiving side still refuses while a turn runs.

### 3. Level-of-abstraction fit

Simplest sound route: the part that sends the reminder and the part that shows its time already share one calculation. The distance is kept there, so both say the same.

### Framework generality

Instar reminds a project that has steps to do and makes no progress. The reminder costs the project one whole turn.

### 4. Signal and authority

It gives no new authority. It holds back a reminder for a limited time and changes nothing about a project. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The longer distances after several reminders, the weekly limit, the reminder at a stop and the stop of all reminders work as before and are looked at in the same place.

### 6. External surfaces

The reminder to a project, its first line when a wait has ended, and the time of the next reminder on the project page.

### 7. Multi-machine posture

The machine that leads decides about the reminder, from the shared record, so another leading machine reckons the same time. The released step is written into that record too. An older version drops this one field.

### 8. Rollback cost

Reverting the commit brings the old distances back. One extra field in the shared record stays and is not read then.

### Conclusion

A delivered reminder now counts in every case, so the next one keeps its distance. To be compared after the installation: the delivered reminders of one full day before and one full day after it, for the same projects, and how many of them came less than 30 minutes after the one before without progress in between. Ended waits are counted apart. If a part of the record is missing, the total is called unknown.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The hold ends by itself after 30 minutes, or at once with progress. An ended wait counts as news until the next turn. The change can only make reminders rarer; several without progress still move further apart, and the attempts in one standstill stay limited.

### Evidence pointers

tests/unit/MomentumCaptureService.test.ts, tests/unit/chief-of-staff-momentum-s10.test.ts, tests/integration/chief-of-staff-loop.test.ts, tests/e2e/chief-of-staff-alive.test.ts. To be compared after the installation: the delivered reminders of one full day before and one full day after it, for the same projects, and how many of them came less than 30 minutes after the one before without progress in between. Ended waits are counted apart. If a part of the record is missing, the total is called unknown.

### Seen before

- **At least 30 minutes between two reminders without progress in between,** also when a background task ran at the time of the first one, and also when a new standstill has begun since. Before, a background task took the first one out of the clock.
- **A refused reminder does not start the time.** Only one that was really delivered does.
- **The first reminder still comes at the stop,** and after real progress the next step is still handed over at once.
- **News is not held back by this distance:** when a wait has ended for a step that is ready now, the project hears it, and the text says so: “The wait ended for the following step.”
- **Only a real release counts as news.** The step must have been held before, must be free now, no other wait may hold it, and it must not be a step that only the owner can confirm.
- **The project page and the check before the sending show the same time** for the next reminder.
- **Limit:** one reminder right after a turn is still possible, when the project stops with a step that is ready. That is intended. What ends is the second one a few minutes later.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 29 December 2026, against 113 standards. The run named four points. One was right about the text and is repaired, three are answered here.

- **Why 30 minutes.** It is not a new number. It is the shortest distance that already stood between two reminders; a delivery was lost from that clock when a background task ran. Judging each case by a model would cost a call for every look, to save a reminder. Progress ends the distance at once, and a step that has just become free goes past it.
- **One hour for a running turn.** Right: that sentence belonged to an earlier, wider version. The rule is no longer in this change, and the text no longer names it.
- **The longer distances and the weekly limit.** They stand unchanged and are not part of this change.
- **Does it settle.** Yes. The change only ever makes reminders rarer: a delivery that was left out of the clock now counts. Several reminders without progress still move further apart, and the attempts in one standstill are limited as before. A release counts as news once, for a step that a wait really held, and only until the next turn.

### Second-pass review

**Reviewer:** echo-claude-builder-three, not the author
**Verdict:** CODE PASS on 29 December 2026, by reading, with one clause tried by the reader on invented steps; read on bd6de220d892f6513416885c468f363327877599, and the PASS covers the same head with exactly that clause and its case, 263ffc9420fa30c8383ad3e6b6755ab63e1e3894

- An earlier, wider version also held every reminder for 30 minutes after each turn. Its long run was red: that contradicted the written rule that a stop is answered at the stop. The project that owns the reminder decided that only a repeat waits, and the wide part was taken out.
- Checked by the reader: nothing of the wide part is left; a delivery keeps its 30 minutes even when a background task excuses it, and costs no failure; a released step passes that distance only while its reading is fresh, and the next turn ends the news.
- Found by two readers independently: a step only the owner can confirm could hide a workable step released with it. Repaired at the choice of the step, with a case of its own.
- The meaning was read by the project that owns the reminder: PASS on 29 December 2026 on 263ffc9420fa30c8383ad3e6b6755ab63e1e3894.

Laid on a newer head as 234ad93791d6d549548f77e7bc3390c1999cbcd9: its added and removed lines equal those that were read, compared by program.

Laid on the sealed change it stands on, as 626647a867cfb5fb2ba3c55cdcb3b7e4d8212d05: own lines equal again, compared by program.

Laid on the release that carries the sealed change it stands on, as ed6337368414ea473869771447bf287120640964: own lines equal again, compared by program.

Tier 1. Runtime file: src/core/ChiefOfStaffStore.ts, src/core/MomentumCaptureService.ts, src/core/MomentumJudgeService.ts, src/core/ProjectMomentumRecords.ts, src/server/projectMomentumRuntime.ts. Test file: tests/unit/MomentumCaptureService.test.ts, tests/unit/chief-of-staff-momentum-s10.test.ts, tests/integration/chief-of-staff-loop.test.ts, tests/e2e/chief-of-staff-alive.test.ts.

- **Harm removed.** On 28 December 2026 one project was reminded at 15:42:56 and again at 15:49:28 although it worked the whole time, and each reminder cost a full turn. The clock for the next reminder left out a delivery when a background task was running at the time.
- **Smallest change.** The minimum distance that exists is now kept in every case. No new setting, no new timer.
- **Left out on purpose.** The first reminder at a stop, the continuation right after real progress, the longer distances after several reminders, the counting of failures and the weekly limit stay as they are.
- **Over-block and under-block.** Over-block and under-block: when a second reminder is held back.
- **Failure.** If the shared record cannot be read completely, no reminder goes out, as before.
- **Does the server wait?** Nobody waits. The comparison uses times that are already read in the same look. No model is asked.
- **Layer and authority.** It gives no new authority. It holds back a reminder for a limited time and changes nothing about a project. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that leads decides about the reminder, from the shared record, so another leading machine reckons the same time. The released step is written into that record too. An older version drops this one field.
- **External surfaces.** The reminder to a project, its first line when a wait has ended, and the time of the next reminder on the project page.
- **Rollback.** Reverting the commit brings the old distances back. One extra field in the shared record stays and is not read then.
- LIVE: on with the installation

### Seen before

- **At least 30 minutes between two reminders without progress in between,** also when a background task ran at the time of the first one, and also when a new standstill has begun since. Before, a background task took the first one out of the clock.
- **A refused reminder does not start the time.** Only one that was really delivered does.
- **The first reminder still comes at the stop,** and after real progress the next step is still handed over at once.
- **News is not held back by this distance:** when a wait has ended for a step that is ready now, the project hears it, and the text says so: “The wait ended for the following step.”
- **Only a real release counts as news.** The step must have been held before, must be free now, no other wait may hold it, and it must not be a step that only the owner can confirm.
- **The project page and the check before the sending show the same time** for the next reminder.
- **Limit:** one reminder right after a turn is still possible, when the project stops with a step that is ready. That is intended. What ends is the second one a few minutes later.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 29 December 2026, against 113 standards. The run named four points. One was right about the text and is repaired, three are answered here.

- **Why 30 minutes.** It is not a new number. It is the shortest distance that already stood between two reminders; a delivery was lost from that clock when a background task ran. Judging each case by a model would cost a call for every look, to save a reminder. Progress ends the distance at once, and a step that has just become free goes past it.
- **One hour for a running turn.** Right: that sentence belonged to an earlier, wider version. The rule is no longer in this change, and the text no longer names it.
- **The longer distances and the weekly limit.** They stand unchanged and are not part of this change.
- **Does it settle.** Yes. The change only ever makes reminders rarer: a delivery that was left out of the clock now counts. Several reminders without progress still move further apart, and the attempts in one standstill are limited as before. A release counts as news once, for a step that a wait really held, and only until the next turn.

### Framework generality

Instar reminds a project that has steps to do and makes no progress. The reminder costs the project one whole turn.

## Member: The agent says when a project cannot be read

- **Harm:** The agent looks at its tracked projects at regular times and wakes one that stands still. When it cannot read a project, it cannot tell whether the project stands still. It noted that for itself and went on, so a project could stay without supervision for hours and nobody knew.
- **Smallest change:** one small record of its own, and one more reason in the pass that already sends letters about projects. No new watcher, no new timer and no new setting. The looks themselves and their record stay as they are.
- **Left out on purpose:** a machine that gives no answer (that has its own notice), a project that another machine reads well, paused and parked projects, old numbers and unanswered questions to a model.

### Summary of the change

MomentumUnread.ts (new): the record with the times, how the notes of several machines are read together, and what one look has to write; projectMomentumCaptureRuntime.ts and projectMomentumRuntime.ts: every machine notes this for the projects it has part in, from the shared view, before the check for the lease; ChiefOfStaffLoop.ts: which of several projects can be read, answered on one read; MomentumOwnerFixService.ts: one request and one letter for each such time, apart from the other alarms of the project.

### Decision-point inventory

None. A fixed rule about two times, no judgment.

### 1. Over-block

None. Nothing is stopped or delayed.

### 2. Under-block

A project whose computer gives no answer brings no letter from this change. The same is true for a project that no computer has and no session serves. If the record of the projects cannot be read at all, nothing can be written and nothing is told.

### 3. Level-of-abstraction fit

Simplest sound route: the pass that every machine already runs every few minutes, and the pass that already sends letters about projects.

### Framework generality

No framework difference. The looks and the letter are made by the server for every framework.

### 4. Signal and authority

None is given. The letter asks for a diagnosis; it wakes nothing, repairs nothing and approves nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

Other alarms of the same project are sent and closed apart from this one. The guard against repeated wakes does not count this letter.

### 6. External surfaces

One more internal letter. No screen, no route and no setting changes.

### 7. Multi-machine posture

The times stand in a shared record, so a machine that takes over the project or the letters goes on counting. Every machine asks for the projects it has part in, also without the lease, and only notes the answer. The machine with the lease alone sends the letter. If two machines note times for the same project, a successful look of either one ends them, and of the open ones the earliest start counts. A start that has not reached the other machine before a move is not known there, so the letter comes later. The clocks of both machines are used; a small difference moves the 30 minutes by as much. A machine with an older version notes nothing.

### 8. Rollback cost

Revert the commit. The notes stay in the records and are no longer read.

### Conclusion

A project that nobody can read is told once, to the team that can find out why. To be looked at after the installation: two days later Project Momentum reads from the notes the longest time a tracked project stayed unreadable without a letter, counting also the times that brought no letter and those still open. The aim is 45 minutes or less.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A successful look ends it and withdraws the request. A project that rests brings no letter. Nothing repeats by itself.

### Evidence pointers

tests/unit/MomentumOwnerFix.test.ts, tests/unit/projectMomentumCaptureRuntime.test.ts, tests/unit/chief-of-staff-momentum-s12.test.ts, tests/unit/project-momentum-wiring.test.ts, tests/e2e/project-momentum-alive.test.ts. To be looked at after the installation: two days later Project Momentum reads from the notes the longest time a tracked project stayed unreadable without a letter, counting also the times that brought no letter and those still open. The aim is 45 minutes or less.

### Seen before

- **Searched:** every place that looks at a project, every place that notes a failed look, and every letter about projects.
- **Found:** a failed look was written as "could not check" and led to no letter. A letter about failed evidence exists only for outside sources such as a pull request.
- **Also found:** the machine that makes the regular looks can only read projects it has itself. For all others the look fails as a matter of course, so counting every failed look would have told a lie about most projects.

### Constitution check

One completed run on the final record on 29 December 2026 at 05:31 Pacific, 113 standards, five possible points, all answered here:

- **Why 30 fixed minutes (Judgment Within Floors)?** A single failed look is ordinary: a restart or a move of a project causes one, and the next look a few minutes later succeeds. The proof is two failed looks at least 30 minutes apart, with no successful one between them. The letter asks a team to look; the judgment what to do is theirs. Nothing else waits for it, and the ordinary looks go on as before.
- **Can two clocks hide a time (Cross-Machine Coherence Under Degraded Conditions)?** Not for good. If a computer with a fast clock notes a success, a time that began just before it can be ended too early. The next failed look then starts a new time, so the letter comes later by about the difference of the clocks. This limit stands under the posture for several computers.
- **Does the later count hide a project that never brought a letter (Observability)?** The sentence was unclear and is changed: the count takes every time from the notes, also one that brought no letter and one that is still open.
- **May the recipient know of the project (An Instar Agent Always Serves a Team)?** The letter stays inside the agent. It goes to the one internal conversation that the owner's settings name for such faults, holds the key of the project and a time, and no word of its content. It gives nobody a right to read the project.
- **Where are date, time and number of this check (no claim of done without evidence)?** The check read the record before its own result could be written into it. They stand in the first line now.

### Second-pass review

**Reviewer:** Two other sessions, on 29 December 2026: Project Momentum read the meaning, and a second builder read the code. Neither wrote any of the change, the cases or this record.

**Verdict:** PASS

1. Both refused an earlier form: the time was kept in the record of the ordinary looks, and a project that moves to another computer would have lost its start. The time has a record of its own now, and every computer reads the shared view for it.
2. The reader of the code also asked that the question on every computer writes nothing but this time, and that it does not cost one read per project. Both hold: one read answers for all projects of a computer.
3. The same reader found that an old note arriving late could have caused a second letter for the same time. The letter now carries the start it was sent for, and only a successful look after that start ends it.
4. The reader of the meaning asked that the paper does not promise the letter at exactly 30 minutes: it goes out at the first pass after the proof has reached the sending computer.
5. The first run of the new cases found a fault of the author: the record store would have refused the request behind the letter, because one of its fields had the wrong form. It is repaired, and the case on the running server now asks the rules of the real store. The reader of the code read this last difference and passed it, after looking for any other record of this path that the store could refuse.

Tier 1. Runtime file: src/core/MomentumUnread.ts, src/core/MomentumOwnerFixService.ts, src/core/ChiefOfStaffLoop.ts, src/server/projectMomentumCaptureRuntime.ts, src/server/projectMomentumRuntime.ts. Test file: tests/unit/MomentumOwnerFix.test.ts, tests/unit/projectMomentumCaptureRuntime.test.ts, tests/unit/chief-of-staff-momentum-s12.test.ts, tests/unit/project-momentum-wiring.test.ts, tests/e2e/project-momentum-alive.test.ts.

- **Harm removed.** The agent looks at its tracked projects at regular times and wakes one that stands still. When it cannot read a project, it cannot tell whether the project stands still. It noted that for itself and went on, so a project could stay without supervision for hours and nobody knew.
- **Smallest change.** One small record of its own, and one more reason in the pass that already sends letters about projects. No new watcher, no new timer and no new setting. The looks themselves and their record stay as they are.
- **Left out on purpose.** A machine that gives no answer (that has its own notice), a project that another machine reads well, paused and parked projects, old numbers and unanswered questions to a model.
- **Over-block and under-block.** A project may be found unreadable while it moves well. The letter then costs one look by the internal conversation.
- **Failure.** If the state of the project (paused, parked, closed) cannot be read, the letter goes out. If no recipient is set, the case stays recorded, and the letter goes out when one is set and the project still cannot be read.
- **Does the server wait?** No. Every three minutes a machine asks for all of its own projects together whether they can be read. That is one read of the project records and one of the shared ones, whatever the number of projects, and a note is written only when the time starts, is proven or ends.
- **Layer and authority.** None is given. The letter asks for a diagnosis; it wakes nothing, repairs nothing and approves nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The times stand in a shared record, so a machine that takes over the project or the letters goes on counting. Every machine asks for the projects it has part in, also without the lease, and only notes the answer. The machine with the lease alone sends the letter. If two machines note times for the same project, a successful look of either one ends them, and of the open ones the earliest start counts. A start that has not reached the other machine before a move is not known there, so the letter comes later. The clocks of both machines are used; a small difference moves the 30 minutes by as much. A machine with an older version notes nothing.
- **External surfaces.** One more internal letter. No screen, no route and no setting changes.
- **Rollback.** Revert the commit. The notes stay in the records and are no longer read.
- LIVE: on with the installation; the letter goes out once projectMomentum.diagnosticsConversationKey names an internal conversation

### Seen before

- **Searched:** every place that looks at a project, every place that notes a failed look, and every letter about projects.
- **Found:** a failed look was written as "could not check" and led to no letter. A letter about failed evidence exists only for outside sources such as a pull request.
- **Also found:** the machine that makes the regular looks can only read projects it has itself. For all others the look fails as a matter of course, so counting every failed look would have told a lie about most projects.

### Constitution check

One completed run on the final record on 29 December 2026 at 05:31 Pacific, 113 standards, five possible points, all answered here:

- **Why 30 fixed minutes (Judgment Within Floors)?** A single failed look is ordinary: a restart or a move of a project causes one, and the next look a few minutes later succeeds. The proof is two failed looks at least 30 minutes apart, with no successful one between them. The letter asks a team to look; the judgment what to do is theirs. Nothing else waits for it, and the ordinary looks go on as before.
- **Can two clocks hide a time (Cross-Machine Coherence Under Degraded Conditions)?** Not for good. If a computer with a fast clock notes a success, a time that began just before it can be ended too early. The next failed look then starts a new time, so the letter comes later by about the difference of the clocks. This limit stands under the posture for several computers.
- **Does the later count hide a project that never brought a letter (Observability)?** The sentence was unclear and is changed: the count takes every time from the notes, also one that brought no letter and one that is still open.
- **May the recipient know of the project (An Instar Agent Always Serves a Team)?** The letter stays inside the agent. It goes to the one internal conversation that the owner's settings name for such faults, holds the key of the project and a time, and no word of its content. It gives nobody a right to read the project.
- **Where are date, time and number of this check (no claim of done without evidence)?** The check read the record before its own result could be written into it. They stand in the first line now.

### Framework generality

No framework difference. The looks and the letter are made by the server for every framework.

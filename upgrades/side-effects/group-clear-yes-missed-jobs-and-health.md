# Side-Effects Review — Group: a yes must be clear, a missed job runs once, and failing jobs ask nothing of the owner

**Version / slug:** `group-clear-yes-missed-jobs-and-health`

**Change class:** correction — corrects: observed: a test on the released code counted the answer I don’t approve as a yes, daily jobs set to run-once did not run after the lead of an agent went to another machine and came back, and the list “Needs you” showed failing jobs that the owner cannot repair — surface: the typed answer to the list of unbuilt work and to the list of accepted test coverage, the record of missed job times after a takeover, and the lists “Needs you” and “Health”

1. **Harm, one per member:** (1) An agent that works alone asks its owner whether it may leave planned work unbuilt. The typed answer counted as a yes as soon as a word like “approve” stood anywhere in it. No such case is known from real use; a test on the released code shows it. (2) When another machine led for a while, a daily job whose time fell into that while did not run, although its setting said run-once. The work of that day was missing until the next day. (3) When scheduled jobs kept failing and no session had been told, the owner found that under “Needs you”. Repairing a job is work for the agent, and such an entry hides the ones that really wait for the owner.
2. **Smallest change:** (1) One plain yes counts by itself. Every other answer is read once by its meaning, and only a clear yes to the whole list counts. Both places that read such an answer use the same function. LIVE: on with the installation. (2) A job that may run on exactly this one machine cannot have run elsewhere, so only for such a job run-once now means what it says. The request is written down before the start. LIVE: on with the installation. (3) The entry always stays under “Health” and never goes to “Needs you”. The note that every agent reads about failing jobs says the same. LIVE: on with the installation.
3. **Left out:** (1) Who may answer, which message counts as an answer, and the button on the page stay as they are. (2) Every other job keeps the rule of today, a question. So does a job set to ask or skip. (3) The failure is counted, shown and reported as before, and an agent session is told as before.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A typed answer approves the list of unbuilt work only when it is a clear yes | group-clear-yes-missed-jobs-and-health.md | upgrades/side-effects/clear-yes-missed-jobs-and-health.eli16.md |
| A job that belongs to one computer runs its missed time once after a takeover | group-clear-yes-missed-jobs-and-health.md | upgrades/side-effects/clear-yes-missed-jobs-and-health.eli16.md |
| Scheduled jobs that keep failing stay under Health and no longer ask you to act | group-clear-yes-missed-jobs-and-health.md | upgrades/side-effects/clear-yes-missed-jobs-and-health.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one counts a typed answer as a yes only when it is one, one runs the missed time of a job that belongs to one machine, and one keeps failing jobs out of the list of things that need the owner, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the typed answer a revert does. For the missed time of a job a revert does. For the failing jobs a revert does.

## Side-effects questions

1. **Over-block:** If the model cannot be reached, a real yes in other words does not count; one plain yes and the button still work. A job that somebody ran by hand on another machine in that time runs once more. None for the failing jobs; nothing is stopped.
2. **Under-block:** A model can misread an answer; it says no or unclear when it is not sure. A later no does not take back a yes, and no message says that an answer did not count. If the server stops between the written note and the start, the job does not run late, and the next takeover asks about it. A failure that no agent takes up is seen only under “Health”.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Who may approve is unchanged; one new model call reads what an answer means, and only a clear yes counts. No job runs that its setting does not allow. The lists decide nothing. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The message goes on to the session at once, and the answer is read beside it. The look for missed jobs at the start of the server stays as it is. Counting and telling the agent are unchanged.
6. **External surfaces:** The record of a run names the answer that approved the list; The history of a job shows the late run with its reason; The lists “Needs you” and “Health” on the dashboard and in the app.
7. **Multi-machine posture:** The machine that receives an answer reads it, and the record of the run stays there. Only the machine that leads does this, and it checks the lead again before each start. Each machine reports its own jobs, as before.
8. **Rollback cost:** revert the commit, or one member's files. The search for a word returns; records stay readable. Missed times of bound jobs are questions again; records stay readable. The entry returns to “Needs you”. No stored data changes.

## Framework generality

The answer is read the same way whatever engine runs the session. The server starts the jobs, the same for every engine. The lists come from the server, the same for every engine.

## Self-action

unbounded-self-action: no job is added; the one new timer starts after a takeover, runs each missed job at most once, and ends when none is left.

## Tests

- The typed answer, on 28 December 2026: exactly the seven planned cases fail without the change, and all pass with it.
- The missed time of a job, on 28 December 2026: exactly the planned new cases fail without the change, and all pass with it.
- The failing jobs, on 27 December 2026: two of 32 cases of the two test files fail without the change, and all pass with it.

## 6b. Operator-surface quality

The question about unbuilt work and its button keep their words. The history of a job shows a late run where a gap was. One entry no longer stands under “Needs you”; it stays under “Health”.

## 6c. Delight the user

What was wrong or incomplete is right.

One entry no longer stands under “Needs you”. No layout changes.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One new timer: after a takeover the server looks once a minute whether a job that belongs to this machine alone still owes its missed time. It begins five minutes after the takeover and ends when none is left. An answer is read once and not tried again. Each missed time is asked for at most once, and the look ends when no job is left. The failing jobs add nothing that runs.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** A refusal with the word approve in it counted as a yes. The setting run-once became a question also for a job that no other machine may run. A failing job stood among the things only the owner can settle.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the typed answer; one run for the missed time of a job; one run for the failing jobs), every run completed; every point is answered in the member's record: One completed run for the typed answer, five points, all answered in the record of the change, One completed run for the missed time of a job, five points, all answered in the record of the change, One completed run for the failing jobs, two possible points, both answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Only a clear yes approves

- **Harm:** An agent that works alone asks its owner whether it may leave planned work unbuilt. The typed answer counted as a yes as soon as a word like "approve" stood anywhere in it, so "I don't approve" gave the permission. No such case is known from real use; a test on the released code shows it.
- **Smallest change:** One plain yes counts by itself. Every other answer is read once by its meaning, and only a clear yes to the whole list counts. Both places that read such an answer use the same function.
- **Left out on purpose:** Who may answer, which message counts as an answer, and the button on the page stay as they are.

### Summary of the change

`parseRatificationConfirmation` now says only which list a message answers and whether it is one plain yes. `judgeClearYes` reads every other answer. `isClearYes` joins both, and both places ask it before they record a permission.

### Decision-point inventory

Yes: whether an answer is a clear yes. It is judged by a model, not by a list of words, and doubt means no.

### 1. Over-block

If the model cannot be reached, a real yes in other words does not count. The question stays open; one plain yes or the button on the page still works, and neither needs the model.

### 2. Under-block

A model can misread an answer. It is told to say no or unclear when it is not sure, and a fixed form of its reply is needed for a yes. Two limits stay. Somebody who says yes and later no has given the permission; the later no does not take it back, or while the first is still being read. And when an answer does not count, no message says so.

### 3. Level-of-abstraction fit

Simplest sound route: the shared function is repaired once, and the plain yes needs no model.

### Framework generality

The answer is read by the provider the installation already uses, through the ordinary route for small decisions, whatever framework runs the session.

### 4. Signal and authority

A model reads what an answer means, and that reading can only turn an answer of the verified owner to this list into a permission. Code still decides who answered, which list is meant and what exactly is released. The permission is the owner's, not the model's. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None. The code follows records.

### 5. Interactions

No provider, an error, a time limit of 30 seconds or a reply in another form means: not a yes. The question stays open. An answer that does not count is then read like any other message. A message such as "yes, defer those" that answers no list was left aside before; now it brings the list, as the same words without the yes always did. The single word "ratify" without a reply did not count before and is now read by its meaning. The answer is still never held back or changed on its way to the session.

### 6. External surfaces

A run may end with unbuilt plans only after a clear yes. The entry in the record is the same and names the answer it rests on.

### 6b. Operator-surface quality

Nothing new to press. A clear yes in the owner's own words is enough, and so is the button.

### 7. Multi-machine posture

The machine that receives the answer reads it. The record of the run lives there, as before.

### 8. Rollback cost

Revert the commit. The word search returns. Records stay readable. LIVE: on with the installation.

### Conclusion

A no is never taken for a yes because of a word in it. Seven refusals, conditions and delays in the existing unit file, and one in the file of the second place: five of the seven and that one were a yes on the old code. The existing end-to-end file sends the refusal and then a clear yes in other words through the real receiving path. The reading itself is tested with a stand-in for every form of reply, an error and no provider. The model in operation then read 21 invented answers by hand, once each: 13 that give no permission and 8 that do, in English and German, one with an instruction hidden in it. All 21 were right.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added.

### Evidence pointers

tests/unit/scope-accretion-ratifier.test.ts. Seven refusals, conditions and delays in the existing unit file, and one in the file of the second place: five of the seven and that one were a yes on the old code. The existing end-to-end file sends the refusal and then a clear yes in other words through the real receiving path. The reading itself is tested with a stand-in for every form of reply, an error and no provider. The model in operation then read 21 invented answers by hand, once each: 13 that give no permission and 8 that do, in English and German, one with an instruction hidden in it. All 21 were right.

### Seen before

- **Searched:** our records, the pull requests, the spec of this area and every place in the code that reads a typed yes.\n- **Found:** two users of one shared function. One other reader takes only a single plain word and is right. A third list of yes words belongs to a review that is switched off.\n- **Changed:** the shared function. No second reader.

### Constitution check

One run, five points. The code stays as it is, for these reasons.

- **One plain yes counts without the model.** It counts only as an answer to this very list, from the verified owner, and only when nothing else stands in the message. A single "yes" to one question has no second meaning, and it must work when the model cannot be reached.
- **One try, 30 seconds.** The route for small decisions already tries a second provider when the first one fails. The usual reading takes about five seconds. When both fail, the plain yes and the button still work.
- **The record stays on the machine that runs the work.** It describes a run that lives there. This change does not move it.
- **An answer that does not count gets no message.** That was so before. The session gets the same answer at the same moment and can speak to it. The limit is named in this paper.
- **Proof in real use.** The model in operation read the invented answers by hand before the change was handed over. The receiving path is tested end to end with a stand-in. The first real answer after the installation is looked at and noted.

### Second-pass review

**Reviewer:** No Security Stalls

**Concur: PASS.** Read by a non-author on 28 December 2026.

- The wait between reading an answer and recording it is safe in both places. The first writes by run number on the state read at that moment. The second reads its store anew, refuses a used question and works out the content again after the wait.
- An answer such as "don't ratify" no longer releases anything. That was the same fault.
- "Yes, defer those" without a list now brings the list, and the list asks again. That is right.
- One limit is named: a later "no" does not stop an earlier "yes", also while that one is still being read.

Tier 1. Runtime files: src/core/ScopeAccretionRatifier.ts, src/core/ApprenticeshipMatrixAcceptance.ts, src/server/routes.ts. Test files: tests/unit/scope-accretion-ratifier.test.ts.

- **Harm removed.** An agent that works alone asks its owner whether it may leave planned work unbuilt. The typed answer counted as a yes as soon as a word like "approve" stood anywhere in it, so "I don't approve" gave the permission. No such case is known from real use; a test on the released code shows it.
- **Smallest change.** One plain yes counts by itself. Every other answer is read once by its meaning, and only a clear yes to the whole list counts. Both places that read such an answer use the same function.
- **Left out on purpose.** Who may answer, which message counts as an answer, and the button on the page stay as they are.
- **Over-block.** If the model cannot be reached, a real yes in other words does not count. The question stays open; one plain yes or the button on the page still works, and neither needs the model.
- **Under-block.** A model can misread an answer. It is told to say no or unclear when it is not sure, and a fixed form of its reply is needed for a yes. Two limits stay. Somebody who says yes and later no has given the permission; the later no does not take it back, or while the first is still being read. And when an answer does not count, no message says so.
- **Failure.** No provider, an error, a time limit of 30 seconds or a reply in another form means: not a yes. The question stays open.
- **Does the server wait?** No. The message goes on to the session at once; the reading runs beside it.
- **Layer and authority.** A model reads what an answer means, and that reading can only turn an answer of the verified owner to this list into a permission. Code still decides who answered, which list is meant and what exactly is released. The permission is the owner's, not the model's. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that receives the answer reads it. The record of the run lives there, as before.
- **External surfaces.** A run may end with unbuilt plans only after a clear yes. The entry in the record is the same and names the answer it rests on.
- **Rollback.** Revert the commit. The word search returns. Records stay readable.

### Seen before

- **Searched:** our records, the pull requests, the spec of this area and every place in the code that reads a typed yes.\n- **Found:** two users of one shared function. One other reader takes only a single plain word and is right. A third list of yes words belongs to a review that is switched off.\n- **Changed:** the shared function. No second reader.

### Constitution check

One run, five points. The code stays as it is, for these reasons.

- **One plain yes counts without the model.** It counts only as an answer to this very list, from the verified owner, and only when nothing else stands in the message. A single "yes" to one question has no second meaning, and it must work when the model cannot be reached.
- **One try, 30 seconds.** The route for small decisions already tries a second provider when the first one fails. The usual reading takes about five seconds. When both fail, the plain yes and the button still work.
- **The record stays on the machine that runs the work.** It describes a run that lives there. This change does not move it.
- **An answer that does not count gets no message.** That was so before. The session gets the same answer at the same moment and can speak to it. The limit is named in this paper.
- **Proof in real use.** The model in operation read the invented answers by hand before the change was handed over. The receiving path is tested end to end with a stand-in. The first real answer after the installation is looked at and noted.

### Framework generality

The answer is read by the provider the installation already uses, through the ordinary route for small decisions, whatever framework runs the session.

## Member: A job bound to one machine runs its missed time once

- **Harm:** When another machine led for a while and this one leads again, a daily job whose time fell into that while did not run, although its setting said "run-once". The server turned that setting into a question, because it cannot prove that the other machine did not run the job. The day's work was missing until the next day.
- **Smallest change:** A job that may run on exactly one machine, and that machine is this one, cannot have run elsewhere. Only for such a job "run-once" now means what it says. One file, no new setting, no route.
- **Left out on purpose:** Every other job keeps today's rule: a question. So does a job set to "ask" or "skip".

### Summary of the change

`checkMissedJobs` asks for jobs with `run-once` whether they are bound to this machine alone. Those are written down as requested and put on a list. A timer starts them one by one through the existing start for missed times. Right before a start it asks again: lead held, not paused, not read-only, still switched on, still bound to this machine alone, not run meanwhile.

### Decision-point inventory

None by a model.

### 1. Over-block

A job that ran by hand on another machine in that time, against its own setting, runs once more. A job that writes a report to a person writes it late, once.

### 2. Under-block

Three limits. If the server stops between the written note and the start, the job does not run late; the next takeover turns it into a question. The list of waiting jobs is kept in memory, so after a restart within the first five minutes the ordinary look for missed jobs decides. That look comes at the start of the server and catches up a job whose time has passed, when its next time is more than an hour away. A job bound to two machines is still only a question.

### 3. Level-of-abstraction fit

Simplest sound route: the setting, the record and the start exist, and only the case that is certain from the job's own setting is opened.

### Framework generality

The scheduler starts a job the same way for every framework, and the change reads only the job's own settings and the record of missed times.

### 4. Signal and authority

Code compares the job's own settings with this machine's number. It judges nothing and gives no permission. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None. The code follows records.

### 5. Interactions

If the note cannot be written, the job is not started and the log says so. The ordinary look for missed jobs at the start of the server stays. A job that ran meanwhile is dropped from the list. The start behind a witness uses the same code as before.

### 6. External surfaces

The history of a job shows the late run with its reason. The record of missed times shows the request before the start.

### 6b. Operator-surface quality

Nothing new to press or to read.

### 7. Multi-machine posture

Only the machine that leads does this, and it asks again for the lead right before each start. No other machine is asked or told.

### 8. Rollback cost

Revert the commit. Missed times of bound jobs are questions again; records stay readable. LIVE: on with the installation.

### Conclusion

A job that only one machine may run gets its missed time back. Two new cases in the existing test file for missed times. The first lets a machine take the lead again, with one bound job, one bound to two machines and one bound elsewhere: the bound one is started once, after five minutes, and the note was written before the start. The second repeats the takeover after a start that may have been cut off: the job is not started again and a question is recorded.

### Class-Closure Declaration

`unbounded-self-action`: closure guard. A timer starts jobs by itself. Bound: at most one start per job and missed time, written down before it happens; a repeated takeover finds the note and does not start again. The timer ends when its list is empty.

### Evidence pointers

tests/unit/promotion-catch-up.test.ts. Two new cases in the existing test file for missed times. The first lets a machine take the lead again, with one bound job, one bound to two machines and one bound elsewhere: the bound one is started once, after five minutes, and the note was written before the start. The second repeats the takeover after a start that may have been cut off: the job is not started again and a question is recorded.

### Seen before

- **Searched:** our records, the pull requests, the spec of this area and the code that decides about missed times.\n- **Found:** the setting and the written record exist, and a start with a witness that nobody uses yet.\n- **Changed:** the start behind the witness is now also used for a job bound to one machine. No second record.

### Constitution check

One run, five points. Two were wrong words in this paper and are corrected here; three stay as they are, for these reasons.

- **Corrected: the look at the start of the server.** The paper named a wrong limit of half an interval. The code catches up a job whose time has passed when its next time is more than an hour away. A daily job missed an hour ago is therefore caught up at once.
- **Corrected: this change does start jobs by itself.** The paper said that no timer is added. It is bounded: one start per job and missed time, written down before it happens. A repeated takeover finds the note and does not start again. A case proves that.
- **The job's own setting is taken as proof that no other machine ran it.** Every scheduled start on another machine obeys that setting. Only a person who starts the job there by hand goes around it. Then the job runs once more, and the paper says so.
- **A start that was written down and then cut off becomes a question.** On purpose. After the note, nobody can know whether the job began. A second run could send something twice, so a person decides.
- **Five minutes before the first start.** A machine that has just taken the lead is still busy with its own start, and the lead can change again. The jobs concerned are daily or rarer, so five minutes cost them nothing. If the lead is lost before that, nothing was started.

### Second-pass review

**Reviewer:** Ladder Operations

**Concur: PASS.** Read by a non-author on 28 December 2026, in the code of the head.

- Exactly once: the request is written before the start. A later takeover for the same missed time finds that record and asks a person instead of starting again.
- The waiting list lives in memory. A restart within the five minutes finds no record, so the ordinary startup check or the next takeover decides anew. No run is lost or doubled.
- Right before each start it is asked again: lead held, not paused, not read-only, still switched on, still bound to this machine alone, not run meanwhile.
- The moved block keeps the order of the old one, and the path with a witness uses it too.
- The final head differs from the one read first by one comment, and the comment is true: the notice timer runs every five minutes and the method starts from the beginning each time.

Tier 1. Runtime files: src/scheduler/JobScheduler.ts. Test files: tests/unit/promotion-catch-up.test.ts.

- **Harm removed.** When another machine led for a while and this one leads again, a daily job whose time fell into that while did not run, although its setting said "run-once". The server turned that setting into a question, because it cannot prove that the other machine did not run the job. The day's work was missing until the next day.
- **Smallest change.** A job that may run on exactly one machine, and that machine is this one, cannot have run elsewhere. Only for such a job "run-once" now means what it says. One file, no new setting, no route.
- **Left out on purpose.** Every other job keeps today's rule: a question. So does a job set to "ask" or "skip".
- **Over-block.** A job that ran by hand on another machine in that time, against its own setting, runs once more. A job that writes a report to a person writes it late, once.
- **Under-block.** Three limits. If the server stops between the written note and the start, the job does not run late; the next takeover turns it into a question. The list of waiting jobs is kept in memory, so after a restart within the first five minutes the ordinary look for missed jobs decides. That look comes at the start of the server and catches up a job whose time has passed, when its next time is more than an hour away. A job bound to two machines is still only a question.
- **Failure.** If the note cannot be written, the job is not started and the log says so.
- **Does the server wait?** The start of the server does not wait. The jobs wait five minutes, and up to thirty minutes for the job before them.
- **Layer and authority.** Code compares the job's own settings with this machine's number. It judges nothing and gives no permission. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that leads does this, and it asks again for the lead right before each start. No other machine is asked or told.
- **External surfaces.** The history of a job shows the late run with its reason. The record of missed times shows the request before the start.
- **Rollback.** Revert the commit. Missed times of bound jobs are questions again; records stay readable.

### Seen before

- **Searched:** our records, the pull requests, the spec of this area and the code that decides about missed times.\n- **Found:** the setting and the written record exist, and a start with a witness that nobody uses yet.\n- **Changed:** the start behind the witness is now also used for a job bound to one machine. No second record.

### Constitution check

One run, five points. Two were wrong words in this paper and are corrected here; three stay as they are, for these reasons.

- **Corrected: the look at the start of the server.** The paper named a wrong limit of half an interval. The code catches up a job whose time has passed when its next time is more than an hour away. A daily job missed an hour ago is therefore caught up at once.
- **Corrected: this change does start jobs by itself.** The paper said that no timer is added. It is bounded: one start per job and missed time, written down before it happens. A repeated takeover finds the note and does not start again. A case proves that.
- **The job's own setting is taken as proof that no other machine ran it.** Every scheduled start on another machine obeys that setting. Only a person who starts the job there by hand goes around it. Then the job runs once more, and the paper says so.
- **A start that was written down and then cut off becomes a question.** On purpose. After the note, nobody can know whether the job began. A second run could send something twice, so a person decides.
- **Five minutes before the first start.** A machine that has just taken the lead is still busy with its own start, and the lead can change again. The jobs concerned are daily or rarer, so five minutes cost them nothing. If the lead is lost before that, nothing was started.

### Framework generality

The scheduler starts a job the same way for every framework, and the change reads only the job's own settings and the record of missed times.

## Member: Scheduled jobs that keep failing no longer ask the owner to act

- **Harm:** when scheduled jobs keep failing and no agent session was told, the owner finds "Scheduled jobs keep failing" under "Needs you". There is nothing the owner can do about it: repairing a job is work for the agent. Such an entry hides the ones that really wait for the owner.
- **Smallest change:** the entry always stays under "Health" and never goes to "Needs you". The note that every agent reads about failing jobs says the same.
- **Left out on purpose:** the failure is counted, shown and reported exactly as before. When and how an agent session is told stays as it is.

### Summary of the change

The rule for failing jobs in healthIssues.ts now says once and for all that the owner has nothing to do. The special case for "an agent was told" is gone, because the answer no longer depends on it.

### Decision-point inventory

One, by a fixed rule: the entry appears once the failures in a row add up to five across the jobs. No text is interpreted and no model is asked.

### 1. Over-block

None. The change only decides on which of two lists an entry stands.

### 2. Under-block

If no agent session takes up the failure, nobody is pushed to act by this list. It stays visible under "Health" until the jobs run again.

### 3. Level-of-abstraction fit

Simplest sound route: the table of rules that already says for each entry whether the owner has to act.

### Framework generality

Scheduled jobs belong to the server, not to a framework. It is the same for claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

None. It shows a state. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The health answer still carries the count of failures no agent was told about, for an agent that reads it. No part of the program reads this count any more after this change; it can go with the next change of that place.

### 6. External surfaces

The lists "Needs you" and "Health" on the dashboard and in the app.

### 7. Multi-machine posture

Each machine reports its own jobs, as before. Nothing new is stored or sent.

### 8. Rollback cost

Revert the commit. No stored data changes.

### Conclusion

On a test server with an invented job, the failure stands under "Health" and never under "Needs you". It was seen on the list on 27 December 2026. How often is not counted.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The entry goes away by itself when a job succeeds again, as before.

### Evidence pointers

tests/unit/mobile-health-issues.test.ts, tests/e2e/job-failure-owner-alive.test.ts. It was seen on the list on 27 December 2026. How often is not counted.

### Seen before

- **Searched:** the rules for what is shown under "Health", the list "Needs you", and the earlier change that took the entry off that list once an agent had been told.
- **Found:** that earlier change kept the entry for the owner whenever no agent had been told.
- **Not a repeat:** main still shows it there; two cases fail without this change.
- **Honest limit:** shown on a test server with invented jobs. Why nobody was told in such a case is a question of its own and is not answered here.

### Constitution check

One completed run on 27 December 2026 at 11:32 Pacific, 113 standards, two possible points, both under "Judgment Within Floors":

- **Five failures in a row:** this number is the existing one and is not changed. Below it, a job's own history shows its failed runs, and the agent session that repairs a job is told earlier, after three failures, or two for an important job.
- **Could the owner be needed after all?** Yes, for example when a sign-in ran out. That has its own entries in the same table ("A sign-in ran out", "The Claude key stopped working"), and those still ask the owner to act. The entry about failing jobs only says that jobs fail, not why, so nobody could act on it. If an agent finds a cause that only the owner can remove, it asks for exactly that.

### Second-pass review

**Reviewer:** One Decision Card, a session that wrote neither the change nor this record, read the code on 27 December 2026.

**Verdict:** PASS

1. The entry stays under "Health" with its number of failures; only the list "Needs you" loses it.
2. The health answer still says how many failures no agent was told about.
3. The two planned cases fail without the change.
4. The session that carries the change to the end found one text for all agents that still described the old way. It was corrected in the same change and read again.
5. Later the same day the change was laid on another one that rewrites the same note for agents. One Decision Card did the first reading above. Ladder Operations, which did not write the change either, read this second version: code and tests are line for line the same, and the new sentences of the note were read against the code. PASS.

Tier 1. Runtime file: src/monitoring/healthIssues.ts, src/data/awareness/job-failure-owner.md. Test file: tests/unit/mobile-health-issues.test.ts, tests/e2e/job-failure-owner-alive.test.ts.

- **Harm removed.** When scheduled jobs keep failing and no agent session was told, the owner finds "Scheduled jobs keep failing" under "Needs you". There is nothing the owner can do about it: repairing a job is work for the agent. Such an entry hides the ones that really wait for the owner.
- **Smallest change.** The entry always stays under "Health" and never goes to "Needs you". The note that every agent reads about failing jobs says the same.
- **Left out on purpose.** The failure is counted, shown and reported exactly as before. When and how an agent session is told stays as it is.
- **Over-block and under-block.** Over-block: none; nothing is stopped. Under-block: a failure that no agent takes up is seen only under "Health".
- **Failure.** If the number of failures cannot be read, no entry appears, as before.
- **Does the server wait?** No.
- **Layer and authority.** None. It shows a state. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reports its own jobs, as before. Nothing new is stored or sent.
- **External surfaces.** The lists "Needs you" and "Health" on the dashboard and in the app.
- **Rollback.** Revert the commit. No stored data changes.
- LIVE: on with the installation.

### Seen before

- **Searched:** the rules for what is shown under "Health", the list "Needs you", and the earlier change that took the entry off that list once an agent had been told.
- **Found:** that earlier change kept the entry for the owner whenever no agent had been told.
- **Not a repeat:** main still shows it there; two cases fail without this change.
- **Honest limit:** shown on a test server with invented jobs. Why nobody was told in such a case is a question of its own and is not answered here.

### Constitution check

One completed run on 27 December 2026 at 11:32 Pacific, 113 standards, two possible points, both under "Judgment Within Floors":

- **Five failures in a row:** this number is the existing one and is not changed. Below it, a job's own history shows its failed runs, and the agent session that repairs a job is told earlier, after three failures, or two for an important job.
- **Could the owner be needed after all?** Yes, for example when a sign-in ran out. That has its own entries in the same table ("A sign-in ran out", "The Claude key stopped working"), and those still ask the owner to act. The entry about failing jobs only says that jobs fail, not why, so nobody could act on it. If an agent finds a cause that only the owner can remove, it asks for exactly that.

### Framework generality

Scheduled jobs belong to the server, not to a framework. It is the same for claude-code, codex-cli, gemini-cli or another framework.

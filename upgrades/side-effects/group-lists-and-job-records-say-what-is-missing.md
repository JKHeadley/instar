# Side-Effects Review — Group: cut lists say so, cut-off job runs are closed, sources come from imported history too

**Version / slug:** `group-lists-and-job-records-say-what-is-missing`

**Change class:** correction — corrects: observed: a cut list of requests did not say that entries were missing, the record of a job run that a restart had cut off stayed pending, and a search for a source missed imported history — surface: the list of what a person has asked for, the run record of a scheduled job and the search for a source

1. **Harm, one per member:** (1) The list gives a limited number of entries at a time. The total stood in the answer, but nothing said that entries were left out, so programs that count from the list counted too few. (2) Only the memory of the server knew which session belongs to which run. After a restart nobody closed the run, and nobody could tell a lost run from one still at work. (3) The removal program keeps a folder as long as any running program names one of that name. The test called its folder plainly locked, another test did the same, and a whole run was lost. (4) Searching for a statement could miss its original message, because imported history was ignored and the search stopped at the first few word matches.
2. **Smallest change:** (1) When entries follow, the answer says how many and names the question that gives them. The list takes a starting position for that. LIVE: on with the installation. (2) After a start the server closes a pending run whose session is gone, with the reason. A session that outlives the restart finds its run in the run history. LIVE: on with the installation. (3) The test adds the end of its own temporary folder to every folder name, and it starts a harmless foreign program itself. LIVE: a test only. (4) The search looks at live and imported messages, ranks them before it keeps forty, and offers up to three. LIVE: on with the installation.
3. **Left out:** (1) The limits, the order, the filters and who may read. (2) No alarm, no email, no count of failures and no second start of the job. (3) The rule in the removal program, which keeps too much rather than too little, and that is meant. (4) Who may read a message, who may write a source mark, and any approval.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A list of requests that is cut says how many entries follow | group-lists-and-job-records-say-what-is-missing.md | upgrades/side-effects/lists-and-job-records-say-what-is-missing.eli16.md |
| The record of a job says when a restart cut the job off | group-lists-and-job-records-say-what-is-missing.md | upgrades/side-effects/lists-and-job-records-say-what-is-missing.eli16.md |
| A test of the removal of old work folders no longer fails because of a foreign program | group-lists-and-job-records-say-what-is-missing.md | upgrades/side-effects/lists-and-job-records-say-what-is-missing.eli16.md |
| The search for the source of a statement also finds messages from imported history | group-lists-and-job-records-say-what-is-missing.md | upgrades/side-effects/lists-and-job-records-say-what-is-missing.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets a cut list of requests say how many entries follow, one closes the record of a job run that a restart cut off, one gives a test folder names of its own, and one lets the search for a source look into imported history, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the cut list a revert does. For the interrupted run a revert does. For the folder names a revert does. For the search a revert does.

## Side-effects questions

1. **Over-block:** A starting position that is not a whole number is refused; nobody could send one before. A session that finished while the server was down is closed as cut off too, and the reason says that its result was not recorded. Nothing is refused; only a test changes. A time limit that is not a full time in UTC is refused, with the reason.
2. **Under-block:** The list can change between two portions, so a careful reader keeps each entry once and compares with the total. The look covers the last fourteen days; older open runs stay as they are. The test does not check that its foreign program is seen; that was tried by hand with the old names. A source outside the forty best candidates can be missed, and no result does not mean that the statement was never made.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Nobody gets a new right; who may read stays. Nobody gets a new right. Nobody gets a new right. An imported message proves nothing and approves nothing; the rules of access stay. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. A list that fits answers exactly as before. The repair for interrupted scripts stays; this one is for sessions. The program that removes folders is unchanged. One search can use two calls of the daily allowance for write checks and not one.
6. **External surfaces:** Two more fields in the answer of one route, and one more parameter; The run history of the jobs, on their page and in its route; None; The answer of the source search.
7. **Multi-machine posture:** Each machine answers from its own copy of the record, as before. Each machine closes only runs that it started itself, and one that may only read does nothing. The test uses its own temporary folder on each machine. Each computer looks into its own messages. An older one gives only the day, and then a day counts only if it fits as a whole.
8. **Rollback cost:** revert the commit, or one member's files. A cut list no longer says so. Nothing stored changes. Later interrupted runs stay pending again. Closed records stay closed and are correct. The test can fail again because of a foreign program. The search ignores imported history again. Nothing stored changes.

## Framework generality

The route reads the record of requests, which is the same for every engine. The record of a run is the same for every engine. The test does not depend on the engine. The search uses the shared record of messages and the existing choice of a model.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The cut list, on 28 December 2026: one planned case of the route fails without the change. With it 1769 cases of the 95 files of its first run pass and three are left out.
- The interrupted run, on 28 December 2026: two planned cases in the test file of the scheduler, one with seven runs of which only two are closed, one with a session that outlived the restart.
- The folder names, on 28 December 2026: ten files with 213 cases pass on a free Linux machine. With the old names and the same foreign program exactly the one case for the locked folder fails.
- The search, on 28 December 2026: cases for the sender, imports, the time limit, answers of other computers and a missing model pass; a sealed set of examples was judged separately.

## 6b. Operator-surface quality

No page changes. No page changes. No page changes. No page changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No loop; when nothing follows, no next question is given, so reading on always ends. One look after each start of the server; a failed look waits for the next start. No loop. No loop; one call for other wordings and one for the ranking.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The answer named the total and not that entries were missing. An interrupted run stayed pending for good. The test shared a plain folder name with another test. The search saw only live messages and the first word matches.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the cut list; one run for the interrupted run; one run for the folder names; one run for the search), every run completed; every point is answered in the member's record: One completed run for the cut list, two points, both answered in the record of the change, One completed run for the interrupted run, five points, all answered in the record of the change, One completed run for the folder names, one remark, answered in the record of the change, One completed run for the search, five questions, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A cut list of requests says how many are missing

- **Harm:** The list of the owner's requests gives a limited number of entries at a time. The total stood in the answer, but nothing said that entries were left out. Programs that count from the list counted too little without noticing.
- **Smallest change:** When entries follow, the answer says how many and names the question that gives them. The list takes a starting position for that. One route, no setting.
- **Left out on purpose:** The limits, the order, the filters and who may read stay as they are. A list that is not cut answers exactly as before.

### Summary of the change

The route takes the portion from the starting position. If entries follow, it adds their number and the next question with the same filters. Both are made from the list after the reader's own filter, so a reader learns nothing about entries they may not see. A limit with a fraction is rounded down.

### Decision-point inventory

None by a model.

### 1. Over-block

A request for a starting position that is not a whole number is refused. Nobody could send one before, so no existing reader is affected.

### 2. Under-block

Two limits. The list can change between two portions; a reader who counts keeps each entry once by its id and compares that number with the total. The messages that can come along with a conversation or a project are not part of the next question, because they came with the first portion.

### 3. Level-of-abstraction fit

Simplest sound route: the total and the order exist, and the answer only has to say that it stops early.

### Framework generality

The route reads the request record, which is the same for every framework.

### 4. Signal and authority

Code counts entries. It judges nothing, holds nothing back and gives no permission. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None. The code follows records.

### 5. Interactions

A wrong starting position is answered with 400 and a sentence that names the rule. The pages that show requests do not use this route's portions. The daily review reads the record itself. Our own programs that count from the list compare with the total since 28 December and give no number when it differs. To be looked at after the installation: they then follow the next question.

### 6. External surfaces

The answer of one read route, the text about it for agents and its entry in the list of capabilities.

### 6b. Operator-surface quality

Nothing new to press or to read.

### 7. Multi-machine posture

Each machine answers from its own copy of the record, as before.

### 8. Rollback cost

Revert the commit. No stored data is changed. LIVE: on with the installation.

### Conclusion

A short answer no longer looks like a complete one. One new case in the existing test file of these routes, through the real route. It reads a list longer than the limit, follows the question in the answer and finds every entry once. It also covers the usual portion, a filter that stays in the next question, a last portion without the new fields, and refused starting positions.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added.

### Evidence pointers

tests/integration/intent-alignment-routes.test.ts. One new case in the existing test file of these routes, through the real route. It reads a list longer than the limit, follows the question in the answer and finds every entry once. It also covers the usual portion, a filter that stays in the next question, a last portion without the new fields, and refused starting positions.

### Seen before

- **Searched:** our records, the pull requests and the code of the request routes.
- **Found:** the total was already in the answer, and the order of the list is fixed.
- **Changed:** the answer says when it is cut. Nothing new is stored.

### Constitution check

One run, two points. The code stays.

- **Equal numbers do not prove that a list is complete if it changed between two portions.** Right, and the paper said it too loosely. A reader who counts keeps each entry once by its id and compares that number with the total; an entry that came twice then shows as one missing. The paper now says so. Freezing the list for a reader would need stored state for a case nobody has seen.
- **The record does not name the guards at the start and at the limit.** They are these. The starting position is a whole number from 0 up and is refused otherwise. The size of a portion stays between 1 and 500. When nothing follows, no next question is given, so reading on always ends.

### Second-pass review

**Reviewer:** Codex Builder One

**Concur: PASS.** Read by a non-author on 28 December 2026.

- The first reading sent the change back for one line: a limit below one would have given the usual portion instead of a single entry. The limit is now bounded first and rounded afterwards, and the case covers it.
- What a reader may see and all filters are applied before the total, the rest and the next question are made. A reader with nothing to see gets exactly the empty answer.

Tier 1. Runtime files: src/server/intentAlignmentRoutes.ts. Test files: tests/integration/intent-alignment-routes.test.ts.

- **Harm removed.** The list of the owner's requests gives a limited number of entries at a time. The total stood in the answer, but nothing said that entries were left out. Programs that count from the list counted too little without noticing.
- **Smallest change.** When entries follow, the answer says how many and names the question that gives them. The list takes a starting position for that. One route, no setting.
- **Left out on purpose.** The limits, the order, the filters and who may read stay as they are. A list that is not cut answers exactly as before.
- **Over-block.** A request for a starting position that is not a whole number is refused. Nobody could send one before, so no existing reader is affected.
- **Under-block.** Two limits. The list can change between two portions; a reader who counts keeps each entry once by its id and compares that number with the total. The messages that can come along with a conversation or a project are not part of the next question, because they came with the first portion.
- **Failure.** A wrong starting position is answered with 400 and a sentence that names the rule.
- **Does the server wait?** No new wait. The list is made as before.
- **Layer and authority.** Code counts entries. It judges nothing, holds nothing back and gives no permission. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine answers from its own copy of the record, as before.
- **External surfaces.** The answer of one read route, the text about it for agents and its entry in the list of capabilities.
- **Rollback.** Revert the commit. No stored data is changed.

### Seen before

- **Searched:** our records, the pull requests and the code of the request routes.
- **Found:** the total was already in the answer, and the order of the list is fixed.
- **Changed:** the answer says when it is cut. Nothing new is stored.

### Constitution check

One run, two points. The code stays.

- **Equal numbers do not prove that a list is complete if it changed between two portions.** Right, and the paper said it too loosely. A reader who counts keeps each entry once by its id and compares that number with the total; an entry that came twice then shows as one missing. The paper now says so. Freezing the list for a reader would need stored state for a case nobody has seen.
- **The record does not name the guards at the start and at the limit.** They are these. The starting position is a whole number from 0 up and is refused otherwise. The size of a portion stays between 1 and 500. When nothing follows, no next question is given, so reading on always ends.

### Framework generality

The route reads the request record, which is the same for every framework.

## Member: A job run that a restart cut off is closed

- **Harm:** Which run a job's session belongs to was kept only in the server's memory. After a restart nobody closed the run, and it read as pending for good. The regular audit of the jobs reported such runs again each time, and nobody could tell a lost run from one still at work.
- **Smallest change:** When the server is ready again, a pending run whose session is gone is closed with the reason. A session that outlives the restart finds its run in the run history. One file, no setting, no route.
- **Left out on purpose:** No alarm, no email to the owner, no failure streak and no second start of the job. The runs of scripts already have such a repair.

### Summary of the change

`closeRunsCutOffByRestart` in the scheduler runs once after the start, when the server is ready and before missed jobs are looked at. It closes pending runs of job sessions of this machine that no session record shows as running or starting. `notifyJobComplete` finds the run through the run history when the memory does not know it.

### Decision-point inventory

None by a model.

### 1. Over-block

A session that finished its work while the server was down is closed as cut off too. The reason says that its result was not recorded, which is what is known.

### 2. Under-block

Four limits. The look covers the last fourteen days of runs; older open ones stay as they are. A session whose record still says running, although the program is gone, keeps its run open until the session monitor or the next start closes the record. If the record of a living session is lost or cannot be read, its run is closed as cut off although the work goes on; the history then has a wrong line and no work is lost. A machine that starts read-only and takes the lead later closes such runs only at its next start.

### 3. Level-of-abstraction fit

Simplest sound route: the history already names the session of each run, and the start already has a moment for work of this kind.

### Framework generality

The run record is the same for every framework, and the change reads only that record and the session record.

### 4. Signal and authority

Code compares two written records. It judges nothing, holds nothing back and gives no permission. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None. The code follows records.

### 5. Interactions

If the history or the session records cannot be read, the runs stay pending, as before, the log says so, and the next start tries again. The hourly email sweep looks for finished runs without a mail. A closed run carries the mark that keeps it out of that sweep. The start of the server ends leftover job sessions after the scheduler has started; the look comes later, when that is done. A run that is already finished is never written again, by the existing rule of the history.

### 6. External surfaces

The run history of the jobs, in the page of the jobs and in its route.

### 6b. Operator-surface quality

Nothing new to press or to read.

### 7. Multi-machine posture

Each machine closes only runs that it started itself. A machine that may only read does nothing.

### 8. Rollback cost

Revert the commit. Closed records stay closed and are correct; later runs that a restart cuts off stay pending again. LIVE: on with the installation.

### Conclusion

A run that a restart ended says so. Two new cases in the existing test file of the scheduler. The first starts the scheduler over a run history with seven runs: two whose sessions are gone, one alive, one still starting, one of another machine, one of a script and one finished. Only the first two are closed, the job's own state is unchanged, and the hourly email sweep reports the finished run alone. The second ends a session that outlived the restart and reads its real result in the record.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added.

### Evidence pointers

tests/unit/JobScheduler.test.ts. Two new cases in the existing test file of the scheduler. The first starts the scheduler over a run history with seven runs: two whose sessions are gone, one alive, one still starting, one of another machine, one of a script and one finished. Only the first two are closed, the job's own state is unchanged, and the hourly email sweep reports the finished run alone. The second ends a session that outlived the restart and reads its real result in the record.

### Seen before

- **Searched:** our records, the pull requests and the code that starts, ends and records job runs.
- **Found:** the repair for interrupted scripts, and the run history, which holds the session's name of every run.
- **Changed:** the scheduler asks the history. Nothing new is stored.

### Constitution check

One run, five points. All stay as they are, for these reasons.

- **Runs older than fourteen days stay open.** The look comes at every start of the server, and a server starts far more often than that. Only runs left open long before this change are outside. Nobody waits for them, and reading the whole history at a start would slow it.
- **A record that says running can be wrong.** Then the run stays open, as before. That is the safe side: a run still at work must never be noted as failed. The session monitor corrects such a record, and the next look closes the run.
- **A failed look waits for the next start.** As before this change, the runs then stay pending and the log says so. Nothing is lost by it.
- **The job is not started again and nobody is alarmed.** On purpose. A scheduled job has a next time, and the existing look for missed jobs decides whether it runs earlier. This change writes down what happened.
- **The proof here is made of cases.** They run the real start of the scheduler over a real run history. After the installation, a run that a restart left open in the last days is read back and must be closed with the reason.

### Second-pass review

**Reviewer:** No Security Stalls

**Concur: PASS.** Read by a non-author on 28 December 2026.

- The first reading sent the change back for one line: the hourly email sweep would have told the owner that a job failed, although our own restart had cut it off. A closed run now carries the mark that keeps it out of the sweep, and the first case covers it.
- The order at the start was read and is right: ended sessions are cleared before the server is ready, so a cut-off run is not reported as finished, and a session that may still live keeps its run.
- One expectation of the new case was corrected later, because every start of the scheduler notes once since when a job exists. That line was read too; the source is the same as before.

Tier 1. Runtime files: src/scheduler/JobScheduler.ts. Test files: tests/unit/JobScheduler.test.ts.

- **Harm removed.** Which run a job's session belongs to was kept only in the server's memory. After a restart nobody closed the run, and it read as pending for good. The regular audit of the jobs reported such runs again each time, and nobody could tell a lost run from one still at work.
- **Smallest change.** When the server is ready again, a pending run whose session is gone is closed with the reason. A session that outlives the restart finds its run in the run history. One file, no setting, no route.
- **Left out on purpose.** No alarm, no email to the owner, no failure streak and no second start of the job. The runs of scripts already have such a repair.
- **Over-block.** A session that finished its work while the server was down is closed as cut off too. The reason says that its result was not recorded, which is what is known.
- **Under-block.** Four limits. The look covers the last fourteen days of runs; older open ones stay as they are. A session whose record still says running, although the program is gone, keeps its run open until the session monitor or the next start closes the record. If the record of a living session is lost or cannot be read, its run is closed as cut off although the work goes on; the history then has a wrong line and no work is lost. A machine that starts read-only and takes the lead later closes such runs only at its next start.
- **Failure.** If the history or the session records cannot be read, the runs stay pending, as before, the log says so, and the next start tries again.
- **Does the server wait?** No new wait. The look uses the moment at which missed jobs are looked at.
- **Layer and authority.** Code compares two written records. It judges nothing, holds nothing back and gives no permission. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine closes only runs that it started itself. A machine that may only read does nothing.
- **External surfaces.** The run history of the jobs, in the page of the jobs and in its route.
- **Rollback.** Revert the commit. Closed records stay closed and are correct; later runs that a restart cuts off stay pending again.

### Seen before

- **Searched:** our records, the pull requests and the code that starts, ends and records job runs.
- **Found:** the repair for interrupted scripts, and the run history, which holds the session's name of every run.
- **Changed:** the scheduler asks the history. Nothing new is stored.

### Constitution check

One run, five points. All stay as they are, for these reasons.

- **Runs older than fourteen days stay open.** The look comes at every start of the server, and a server starts far more often than that. Only runs left open long before this change are outside. Nobody waits for them, and reading the whole history at a start would slow it.
- **A record that says running can be wrong.** Then the run stays open, as before. That is the safe side: a run still at work must never be noted as failed. The session monitor corrects such a record, and the next look closes the run.
- **A failed look waits for the next start.** As before this change, the runs then stay pending and the log says so. Nothing is lost by it.
- **The job is not started again and nobody is alarmed.** On purpose. A scheduled job has a next time, and the existing look for missed jobs decides whether it runs earlier. This change writes down what happened.
- **The proof here is made of cases.** They run the real start of the scheduler over a real run history. After the installation, a run that a restart left open in the last days is read back and must be closed with the reason.

### Framework generality

The run record is the same for every framework, and the change reads only that record and the session record.

## Member: Test only: the live removal test has folder names of its own

### Three questions

1. **Harm removed, and how often:** on 28 December 2026 a full test run was red by one case that has nothing to do with the change it tested. The run was lost and had to be done again.
2. **Smallest change:** the test adds the end of its own temporary folder to every folder name it makes, and the case itself starts a harmless process that names a foreign folder called `locked`. No time limit changed.
3. **Left out on purpose:** the rule in the program. It keeps a folder as soon as any running process names one of that name, wherever it lies. That keeps too much rather than too little, and it is meant so.

### What is known and what is inferred

- The cause was reproduced on demand: with a foreign process that names such a folder, the compiled program gives exactly the result of the lost run; without it, the expected one.
- Which process it was in the lost run is not known. Another test makes a folder of the same name with Git commands and belongs to the same full run; its start time was not kept.
- The other tests of this program hand in their own list of processes or do not ask whether a folder is in use, so they cannot meet this.

### What changes

- `tests/integration/agent-worktree-reclaim-live.test.ts`: folder names carry the end of the temporary folder; the main case starts a foreign process that names `locked` and ends it afterwards; if the reason is missing again, the entry of the report is printed with it.

### 1. Over-block

None. A folder that is locked must still be kept for exactly that reason.

### 2. Under-block

A process that names the full random name would still disturb the test; nothing but the test itself knows that name.

### 3. Level-of-abstraction fit

In the helper of this test file that makes the folders.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

The other cases of the file use the same helper and get the same kind of name.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: the case fails only when the program treats a locked folder wrongly. Changing the program is out: keeping a folder when in doubt is right. Failure prevented: a red run beside a change that has nothing to do with it. Guard: the foreign process in the case itself, which makes the old names fail every time.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the kept report of the red run, the path in the program that decides whether a folder is in use, and all tests that use it
- **Found:** the folder was kept as in use before its lock was looked at; one other test makes a folder of the same name
- **Differs:** the other tests hand in an empty list of processes.

### Constitution check

The check was run once on this text, on 28 December 2026 at 04:15, and it completed. One remark: the case starts a foreign process and does not verify that the program sees it, so it could pass without the disturbance. The test does not check that on its own, that is right. It was tried instead: with the old folder names and this same process the case fails with the sentence of the lost run, and Node returns from the start only when the new program is running. If the process were ever missing, the case would still check what it checked before.

### Second-pass review

**Reviewer:** Ladder Operations (did not write it) read the whole difference: PASS. The foreign process no longer matches the folder names of the test, it is ended after every case, and the program itself is unchanged. The planned red with the old names is exactly the one case, with the sentence of the lost run.

## Member: A search for a source also looks into imported history

- **Harm:** Searching for a statement could miss its original message because the search ignored imported history and stopped at the first few word matches.
- **Smallest change:** The search checks eligible live and imported messages, ranks matches before keeping forty candidates and offers up to three suggestions.
- **Left out on purpose:** The search does not change who can read a message, write a source mark or approve an action.

### Summary of the change

The search checks eligible live and imported messages, ranks matches before keeping forty candidates and offers up to three suggestions. An imported message shows the sender recorded in the import. It cannot prove authorship. An empty result does not mean the statement was never made.

### Decision-point inventory

- The search checks eligible live and imported messages, ranks matches before keeping forty candidates and offers up to three suggestions.
- An imported message shows the sender recorded in the import. It cannot prove authorship. An empty result does not mean the statement was never made.

### 1. Over-block

An imported message shows the sender recorded in the import. It cannot prove authorship. An empty result does not mean the statement was never made.

### 2. Under-block

The checks cover a message at the cutoff, a better match just after it, a missing sender and an imported suggestion that stays unconfirmed. A separate evaluation used a sealed set of examples.

### 3. Level-of-abstraction fit

Simplest sound route: The search checks eligible live and imported messages, ranks matches before keeping forty candidates and offers up to three suggestions.

### Framework generality

The lookup uses the shared message records and the existing subscription routing across frameworks.

### 4. Signal and authority

The sender and access checks still apply. The search offers suggestions only. An imported mark stays unconfirmed and cannot authorize an action. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

A subscription model can suggest alternate wording and rank candidates. An explicit search can use two calls from the daily allowance for write checks, up from one. If a step is unavailable, the response describes the fallback to the original wording or local ranking.

### 5. Interactions

The search answer distinguishes imported suggestions and explains when a wording or ranking step was unavailable. The search does not change who can read a message, write a source mark or approve an action.

### 6. External surfaces

The search answer distinguishes imported suggestions and explains when a wording or ranking step was unavailable.

### 7. Multi-machine posture

Other machines apply the same sender rules. With a cutoff, an older machine that supplies only dates can lose earlier matches from the cutoff day because the time is unknown.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Source searches can suggest original messages from imported history. The tests cover sender identity, imports, date boundaries, peer replies, provider availability and ranking.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The sender and access checks still apply. The search offers suggestions only. An imported mark stays unconfirmed and cannot authorize an action.

### Evidence pointers

tests/e2e/attribution-feature-alive.test.ts, tests/integration/attribution-routes.test.ts, tests/unit/attribution/AttributionAudit.test.ts, tests/unit/attribution/attributionRuntime.test.ts, tests/unit/attribution/findSources.test.ts. The tests cover sender identity, imports, date boundaries, peer replies, provider availability and ranking.

### Seen before

The earlier behavior at 2d54e7efa0bd was checked against the callers in the change record. Searching for a statement could miss its original message because the search ignored imported history and stopped at the first few word matches.

### Constitution check

One run checked 113 standards and all 4,997 characters. It raised five questions about the limits of this search.

- The former search stopped after the first few word matches. The new search scores eligible matches before selecting up to forty previews for the ranking request. This bounds the text sent for ranking. A genuine source below that cutoff can be missed.
- The answer offers up to three suggestions for inspection. A fourth message could also be relevant. The answer is a shortlist, and no match does not prove a statement was never made.
- Rewording helps when a summary uses different words from the original message. Ranking compares the candidate previews with that summary. Each step gets one call within the existing daily allowance. There is no further model loop. If either call fails, the answer names the fallback.
- With a time limit, older machines may give only the day of a message. The search excludes a day unless it ends within the allowed interval. That can leave out an earlier message on the same day. Including an uncertain time could suggest a reply written after the statement.
- The search starts only on request. It checks sender eligibility and the optional time limit before accepting candidates, removes duplicates and ends with suggestions. An imported suggestion cannot verify a source mark. There is no automatic action on a suggestion.

### Second-pass review

**Reviewer:** No Security Stalls

**Verdict:** PASS on the code

The review compared the search and tests with the preceding revision. Automatic filtering of unmarked text leaves explicit lookup and daily audits unchanged. A peer cannot introduce a message later than the cutoff. Imported suggestions cannot confirm authorship.

Tier 1. Runtime file: src/core/attribution/AttributionAudit.ts, src/core/attribution/AttributionJudge.ts, src/core/attribution/AttributionService.ts, src/core/attribution/SourceResolver.ts, src/core/attribution/attributionRuntime.ts, src/core/attribution/findSources.ts, src/core/attribution/sourceLookup.ts, src/memory/TopicMemory.ts, src/server/attributionRoutes.ts. Test file: tests/e2e/attribution-feature-alive.test.ts, tests/integration/attribution-routes.test.ts, tests/unit/attribution/AttributionAudit.test.ts, tests/unit/attribution/attributionRuntime.test.ts, tests/unit/attribution/findSources.test.ts.

- **Harm removed.** Searching for a statement could miss its original message because the search ignored imported history and stopped at the first few word matches.
- **Smallest change.** The search checks eligible live and imported messages, ranks matches before keeping forty candidates and offers up to three suggestions.
- **Left out on purpose.** The search does not change who can read a message, write a source mark or approve an action.
- **Over-block and under-block.** An imported message shows the sender recorded in the import. It cannot prove authorship. An empty result does not mean the statement was never made.
- **Failure.** An imported message shows the sender recorded in the import. It cannot prove authorship. An empty result does not mean the statement was never made.
- **Does the server wait?** An explicit lookup can wait for two subscription model calls. It does not hold a send or a memory write.
- **Layer and authority.** The sender and access checks still apply. The search offers suggestions only. An imported mark stays unconfirmed and cannot authorize an action. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Other machines apply the same sender rules. With a cutoff, an older machine that supplies only dates can lose earlier matches from the cutoff day because the time is unknown.
- **External surfaces.** The search answer distinguishes imported suggestions and explains when a wording or ranking step was unavailable.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

The earlier behavior at 2d54e7efa0bd was checked against the callers in the change record. Searching for a statement could miss its original message because the search ignored imported history and stopped at the first few word matches.

### Constitution check

One run checked 113 standards and all 4,997 characters. It raised five questions about the limits of this search.

- The former search stopped after the first few word matches. The new search scores eligible matches before selecting up to forty previews for the ranking request. This bounds the text sent for ranking. A genuine source below that cutoff can be missed.
- The answer offers up to three suggestions for inspection. A fourth message could also be relevant. The answer is a shortlist, and no match does not prove a statement was never made.
- Rewording helps when a summary uses different words from the original message. Ranking compares the candidate previews with that summary. Each step gets one call within the existing daily allowance. There is no further model loop. If either call fails, the answer names the fallback.
- With a time limit, older machines may give only the day of a message. The search excludes a day unless it ends within the allowed interval. That can leave out an earlier message on the same day. Including an uncertain time could suggest a reply written after the statement.
- The search starts only on request. It checks sender eligibility and the optional time limit before accepting candidates, removes duplicates and ends with suggestions. An imported suggestion cannot verify a source mark. There is no automatic action on a suggestion.

### Framework generality

The lookup uses the shared message records and the existing subscription routing across frameworks.

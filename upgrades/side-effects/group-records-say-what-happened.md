# Side-Effects Review — Group: records and notices say what really happened

**Version / slug:** `group-records-say-what-happened`

**Change class:** correction — corrects: observed: on 26 December 2026 npm took version 0.1.3 and the commit that records it on main was refused one second later, as on 20 October 2026; from 23 November to 25 December 2026 the automatic low-disk notice asked its reader 129 times to type a command; on 26 December 2026 the record of the silent folding trials held not one finished trial; the notes of the three that had begun were valid but arrived cut to their last 200 characters — surface: the publish workflow of threadline-core and the words of the low-disk notice and the silent trials for shortening a long conversation

1. **Harm, one per member:** (1) A publish of threadline-core sends the new version to npm first and records it on main afterwards. When another landing comes in between, the record is refused, and the next publish tries a number npm already has and fails. Seen on 20 October and on 26 December 2026. (2) When automatic cleanup is off, the low-disk notice asked its reader to type an exact command. That went out 129 times from 23 November to 25 December 2026. It also called the cleaner for finished work copies switched off when it was on in preview. (3) A silent trial, which is to show whether a long conversation can be shortened without loss, asks the agent for a note. It received only the last 200 characters of the note, so not one trial ever finished. It also looked in the very second a turn ended, when the agent still counts as busy.
2. **Smallest change:** (1) One condition in one step of the workflow: the job counts on from the number on npm when main is equal to it or behind it. (2) Two sentences of the notice become plain statements: how much can be cleared, and what is off or only in preview. One of them says that the reader can ask there to know more. (3) The trial reads the whole note from the conversation file, only one written after the request. It looks 75 seconds after a turn end, and at most ten trials begin in 24 hours on one machine. An error in that late look is one warning in the log and cannot end the server.
3. **Left out:** (1) A second attempt to push the record, a change of the number by hand, and the publish job of the other package. (2) Every warning, its level and its rhythm, the amounts cleared, all settings and everything that deletes. Whoever does write the command is still served. (3) A longer event for all other readers, a new setting, and every live conversation: none is shortened.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The job takes the higher of the two numbers; a refused record no longer needs a repair by hand | group-records-say-what-happened.md | upgrades/side-effects/records-say-what-happened.eli16.md |
| Two sentences state what can be cleared and what is off or only in preview; warnings, rhythm and deletion stay | group-records-say-what-happened.md | upgrades/side-effects/records-say-what-happened.eli16.md |
| The trial reads the note from the conversation file, looks 75 seconds after a turn end, and begins at most ten times a day | group-records-say-what-happened.md | upgrades/side-effects/records-say-what-happened.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen in real use, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** When npm does not answer, the job takes the number main states, as before. A refused record still ends the run as failed. The notice no longer teaches the exact words for a cleanup by hand; they still work, and the feature page names them. A note further back than the last 4 MB of the conversation file is not found. A late answer to an earlier trial could be taken for the answer to a new one; the harm is one wrong row in a silent trial.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The ordinary release job is another workflow and is unchanged. No program reads the removed sentences. Trials can now finish, so their model calls run in earnest for the first time; the daily number, one trial at a time and the older brakes bound them.
6. **External surfaces:** the words of the low-disk notice and the public feature page of Disk Steward.
7. **Multi-machine posture:** as in the members' records: each change works on the machine where it runs; the low-disk notice is written for every machine by the one that holds the lead, as before.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The silent trials run only for Claude Code sessions, as before; codex-cli and gemini-cli sessions are not tried. The other changes do not depend on the program that runs in a session.

## Self-action

unbounded-self-action: no scheduled job is added; the silent trials wait 75 seconds after a turn end, one timer for each session, which the next turn end replaces.

## Tests

- The new test runs the text of the step with a stand-in for npm: with main at 0.1.2 and npm at 0.1.3 the old step chooses 0.1.2, the new one 0.1.4.
- Seven cases fail without the change. The real steward and the real sender run in all four positions of the two switches, with a stand-in for the cleanup program; the position with both switches on passes before and after.
- Exactly six new cases fail without the change: four on the start of a trial, one on the daily number, one end to end. Without the catch in the timer exactly one more fails; the same error was run as a real process, which ended without the catch and went on with it. It has not been seen on a live server. Three real notes were read whole outside the tests; a finished trial on a running server is not proven yet.

## 6b. Operator-surface quality

No new button. The low-disk notice has new words.

## 6c. Delight the user

A warning about a full disk sets no typing task.

No page of the dashboard or the app differs; one public feature page has new words.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop. A silent trial begins after a rest of 75 seconds, looks a second time after two seconds for a note that is not there yet, and at most ten begin in 24 hours on one machine.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the publish job, five possible points; two led to a correction, the others are answered in the record; the text after the correction was not checked a second time, one run for the low-disk notice, 113 standards, one possible point, answered in the record, two runs, one for the silent trials with five points and one for the catch in the timer with two points, answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A publish of threadline-core counts on from the number npm already has

### Three questions

1. **Harm removed, and how often:** a publish sends the new version to npm first and records it on main afterwards. When another landing reaches main in between, the record is refused. Main then states an old number, and the next publish tries to send a number that npm already has and fails. Seen on 20 October and on 26 December 2026.
2. **Smallest change:** one condition in one step of one workflow: the job counts on from npm's number when main is equal to it or behind it.
3. **Left out on purpose:** the retry loop of the ordinary release job, an edit of the version by hand (it would start a publish nobody needs), and the publish workflow of the witness package, whose last failures have not been read.

### What is known and what is inferred

- Known: until the next publish main goes on stating 0.1.2 although npm has 0.1.3. Nothing in this repository reads that number to decide anything but the next publish.
- Known: when the record cannot reach main, for a lost race or for a refused key, the run still ends as failed, as before. That is true to what happened; it no longer needs a repair by hand.
- Known: the job can count on only when npm returns its current stable version. When npm does not answer, the job takes the number main states, as before. If npm has that number already, npm refuses it, the job fails and nothing is published. The stand-in number for no answer exists for the first publish of a package and is not touched.

### What changes

- `.github/workflows/publish-threadline-core.yml`, step 'Check if version changed': the higher of the two numbers decides, compared as version numbers. If it is npm's, the job sets the package to npm's number and raises it by one.
- `tests/unit/threadline-core-publish-version.test.ts`: runs the text of that step with a stand-in for npm.

### 1. Over-block

None: a number raised by hand above npm's is published as it stands.

### 2. Under-block

A record that cannot reach main still ends the run as failed; the next publish repairs the number.

### 3. Level-of-abstraction fit

In the step that chooses the version, the only place where both numbers are known.

### 4. Signal vs authority compliance

No permission, key, trigger or environment is touched. The release key is used in the same line as before.

### 4b. Judgment-point check

None: two numbers are compared.

### 5. Interactions

The ordinary release job is another workflow and is not touched. The commit still carries the mark that starts no further run.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none: the job runs when the package changes or when a person starts it, as before.

### Simplest robust route
simplestRobustRoute: Required outcome: when npm returns its current stable version, the next publish gets a free number also when the record of the one before is missing. The wider way, pushing the record again up to five times, is out: it covers only a lost race, and main would still have to be repaired by hand after any other refusal. Failure prevented: a publish that tries a used number. Guard: the new test runs the step with main one behind npm and expects the next free number.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: the job runs on the code host.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored. A version npm has already taken stays there; a revert does not take it back.

### Seen before

- **Searched:** open changes about this package, the runs of this workflow, its history on main, the other workflows that push to main
- **Found:** the run of 26 December with the refused push in its log; a commit of 20 October that recorded 0.1.1 on main afterwards
- **Differs:** earlier failures of this workflow were refusals by npm itself, repaired on npm's side on 26 December.

### Constitution check

one run, completed, on 26 December 2026, on a draft that also turned a refused record into a warning. It named five possible faults. Two (Rule 42, a refusal stays a refusal; Rule 26, verify the state) concerned that warning: it was taken out, so a refused record ends the run as failed, as before. Rule 95 (npm not answering) is today's behaviour, not changed here, and is named under Known. Rule 33 (two places state different numbers): the next publish brings them together; a check of its own is not worth its cost for a number only this job reads. Rule 74: the rollback text now says that a version npm has taken stays there. The text after these changes was not checked a second time.

### Second-pass review

**Reviewer:** No Security Stalls (non-author), verdict PASS on the code. Read by a session that did not write it, beside the failed run, npm and main. The version was published, then its record was refused because main had moved. The job now counts on from the registry number when main is equal or behind, keeps a number raised by hand, and behaves as before when the registry does not answer. A refused record still ends the run red, but nothing has to be repaired by hand. Ladder Operations and Identity and Security Levels (both non-authors) read it too and passed it; the limit Identity asked for, npm not answering, is named under Known. 2026-12-26.

## Member: The low-disk notice asks nobody to type an exact command

- **Harm:** when automatic cleanup is off, the low-disk notice asks the reader to type a command to clear space. When the worktree cleaner is off, it invites the reader to ask for it. From 23 November to 25 December 2026 the first request went out 129 times. Since the last correction it goes out only where automatic cleanup is off or in preview, which is the default. The second one was not seen in that time. It also called the cleaner switched off when it was on in preview.
- **Smallest change:** two sentences of the notice become plain statements: how much can be cleared and that automatic cleanup is off or only in preview, and that the worktree cleaner is off or only in preview. The first line also says that the reader can ask there to know more.
- **Left out on purpose:** every warning, its level and its rhythm, the amounts cleared, the kinds of files, the line that cleanup is not freeing enough, all settings and everything that deletes. Whoever does write the command is still served. The aim, clearing space and warning, stays.

### Summary of the change

renderPost states the reclaimable amount and the state of automatic cleanup, and the state of the worktree cleaner, without a request; the first sentence also says that the reader can ask there to know more. pruneEnabled is false both when cleanup is off and when it is in preview, so the sentence names both; reaperArmed is the same. Tier 1.

### Decision-point inventory

None. Every line appears under the same condition as before.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

The notice no longer teaches the exact words for a manual cleanup. They still work, and the feature page still names them.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that writes the notice.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the text comes from a fixed template.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The agent still answers a written request to clear a disk or to switch the cleaner on; those instructions are unchanged. No program reads the removed sentences.

### 6. External surfaces

The text of the low-disk notice and the public feature page of Disk Steward. No route, setting or stored data changes.

### 7. Multi-machine posture

The machine that holds the lease writes the notice for every machine, as before. While versions are mixed, the version of that machine decides the wording. Nothing new is stored or sent between machines.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A warning no longer sets a typing task, and the way to act stays. Counted in the message log: 129 automatic notices with the request from 23 November to 25 December 2026, none after the correction of 25 December on the machines read.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/diskSteward.test.ts, tests/unit/diskStewardPoster.test.ts. Counted in the message log: 129 automatic notices with the request from 23 November to 25 December 2026, none after the correction of 25 December on the machines read.

### Seen before

- **Searched:** the notice, its callers, its tests, what landed on the file, open changes, and all tests for the two sentences.
- **Found:** a change of 25 December stopped the first request where automatic cleanup is on.
- **Differs:** this one covers the machines where cleanup is off or in preview, and the sentence about the worktree cleaner.

### Constitution check

One completed run, 113 standards, one possible point, answered here. Afterwards one sentence of the notice was corrected, because a test showed that it was not true for every machine.

- **Every Warning Has a Path: no direct link or button to the cleanup.** True, and it was so before. The notice is written into the conversation with the agent, so the way to ask is the place where it stands, and the notice now says so. It does not promise a cleanup from there, because that does not work for every machine today. A button in the notice would be a new control for something that deletes files, with its own check of who may press it. That is a separate change and not part of this one.

### Second-pass review

**Reviewer:** No Security Stalls, which did not write the change, read the code. Disk Steward, the owner of the notice, read the meaning. Claude Builder Three wrote the change and this summary of both readings.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. Two sentences change. When a notice goes out, its level, its amounts and what is deleted stay as they are.
2. "Off or only in preview" is true for both states behind each of the two switches. An earlier version still called a cleaner in preview switched off; Disk Steward found it, and a case now reads the real setting.
3. The invitation to ask stands only with the two caches. It promises no cleanup, because a request does not work for every machine today.
4. An earlier version had a separate last line that could stand beside "Nothing here is safe for me to clear automatically". That line is gone, and the clash with it.
5. The written wish to clear a disk is still served, by the instruction for agents and the feature page.
6. Left as it is: the design paper of November still shows the two old sentences. It is a dated record.

Tier 1. Runtime file: src/monitoring/DiskStewardPoster.ts. Test file: tests/unit/diskSteward.test.ts, tests/unit/diskStewardPoster.test.ts.

- **Harm removed.** When automatic cleanup is off, the low-disk notice asks the reader to type a command to clear space. When the worktree cleaner is off, it invites the reader to ask for it. From 23 November to 25 December 2026 the first request went out 129 times. Since the last correction it goes out only where automatic cleanup is off or in preview, which is the default. The second one was not seen in that time. It also called the cleaner switched off when it was on in preview.
- **Smallest change.** Two sentences of the notice become plain statements: how much can be cleared and that automatic cleanup is off or only in preview, and that the worktree cleaner is off or only in preview. The first line also says that the reader can ask there to know more.
- **Left out on purpose.** Every warning, its level and its rhythm, the amounts cleared, the kinds of files, the line that cleanup is not freeing enough, all settings and everything that deletes. Whoever does write the command is still served. The aim, clearing space and warning, stays.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: the line about the worktree cleaner names no way to switch it on; the agent still does so when asked.
- **Failure.** The text is built from the same values as before; no new value is read. If sending fails, the notice is tried again as before.
- **Does the server wait?** No. Only fixed sentences differ.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that holds the lease writes the notice for every machine, as before. While versions are mixed, the version of that machine decides the wording. Nothing new is stored or sent between machines.
- **External surfaces.** The text of the low-disk notice and the public feature page of Disk Steward. No route, setting or stored data changes.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the notice, its callers, its tests, what landed on the file, open changes, and all tests for the two sentences.
- **Found:** a change of 25 December stopped the first request where automatic cleanup is on.
- **Differs:** this one covers the machines where cleanup is off or in preview, and the sentence about the worktree cleaner.

### Constitution check

One completed run, 113 standards, one possible point, answered here. Afterwards one sentence of the notice was corrected, because a test showed that it was not true for every machine.

- **Every Warning Has a Path: no direct link or button to the cleanup.** True, and it was so before. The notice is written into the conversation with the agent, so the way to ask is the place where it stands, and the notice now says so. It does not promise a cleanup from there, because that does not work for every machine today. A button in the notice would be a new control for something that deletes files, with its own check of who may press it. That is a separate change and not part of this one.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the text comes from a fixed template.

## Member: Silent folding trials read the whole answer

A silent trial that tests whether a long conversation can be shortened without loss asks the agent for a note. It got only the last 200 characters of the note, so none ever finished.
It now reads the whole note from the conversation file, and it looks 75 seconds after a turn ends instead of in the same second, when the agent still counts as busy. An error in this late look is one warning in the log and cannot end the server.
At most ten trials begin in a day, because each costs a working agent a turn.
Taken out: nothing; there was nothing to remove. Left out: a longer event for all other readers, a new setting, a retry. Live conversations are still not shortened.

### Summary of the change

Tier 1, two source files. `foldShadowRunnerBoot.ts`: the waiter for the note reads the newest assistant text with the note's schema, written since the request, from the session's transcript; if it is not there yet it looks once more after two seconds; otherwise the event's own text goes to the parser, which refuses it as before. A turn end starts a rest of 75 seconds per session; the next turn end starts it anew, and `stop()` ends it. The body of this timer stands in its own catch with the warning that `wireShadowFoldStop` writes, because an error in a timer has no caller to catch it. `foldShadowRunner.ts`: after the clean-stop check, a trial is skipped as `day-cap` when ten have begun in the last 24 hours, counted from the record, so a restart of the server does not start the count anew.

### Decision-point inventory

None added. Whether the note is good is still judged by the existing parser, checker and audit.

### 1. Over-block

Nothing is blocked.

### 1b. Simplest robust route

Letting the event carry the whole answer would be one line, but it would put whole answers into a store that keeps 200 characters on purpose. The runner already knows the transcript path and already reads it for the clean stop.

### 2. Under-block

- A note longer than the last 4 MB of the transcript is not found; the parser's own limit is lower.
- A new turn that begins within the 75 seconds does not end the rest. The look then falls into the running turn and is refused, as before.
- If the server stops while the runner waits two seconds for a late note, that one run ends up to two seconds later and writes its own row.
- An answer to an earlier trial that ran into its time limit could be taken when it comes after a new request to the same session. Both ask for the same note; the harm is one wrong row in a silent trial.
- Other engines than Claude Code are still not tried.
- The catch covers what runs in the timer itself. A trial that has begun reports its own errors, as before.

### 3. Level-of-abstraction fit

The repair stands where the event is wired to the runner. The runner's own steps are unchanged.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md: the trial is a measurement. It decides nothing about a live conversation.

### 4b. Judgment-point check

No judgment is added or replaced.

### 5. Interactions

- Trials will now finish, so their model calls (audit, questions, grading) will run for the first time in earnest. Many more moments are free for one than are needed, so the day's number is ten. The older brakes stay: one trial at a time, one in three stops, two an hour in one conversation.
- The agent is asked for the note as before; more often, because more stops are found to be at rest. The benefit check and the brakes decide that.
- Secrets are removed from the whole note by the function the event used.

### 6. External surfaces

None. No route, message or setting. The trial record still holds no text of the note.

### 6b. Operator-surface quality

Not touched.

### 6c. Delight the user

None yet. It opens the way to a proof that shortening loses nothing.

### 7. Multi-machine posture

Machine-local by design: a trial runs where the session runs.

### 8. Rollback cost

Revert the commit, or switch `contextBudget.fold.shadow` off, which is read at every look.

### Self-action

None is added. The rest is a delay of an existing trigger, one timer per session, replaced by the next turn end.

### Seen before

- **Searched:** the history of foldShadowRunnerBoot.ts and NativeHookEvents.ts, on 2026-12-26
- **Found:** #3543 (the trial, 21 November)
- **Differs:** no earlier change looked at the note's length; the old test cases handed the runner a whole answer

### Evidence pointers

- Three real notes of 13,214, 8,087 and 13,642 characters pass the real parser and checker.
- On one conversation 7 of 11 refusals as busy were followed by more than 30 seconds of quiet.
- 21 test files that name the changed modules, with files every source change needs, passed on a second machine, joined with main: 232 unit, 24 integration and 2 end-to-end cases, none skipped. One further file, which does not touch this code, passed on the version without the catch in the timer and was not run again.
Counter-proof in two steps, each by the names written down before the run. The old program with the new cases of the trial fails exactly six: four on the trigger, one on the daily number, one end-to-end. The trial without the catch fails exactly one, with the uncaught error of the timer.
The type-check is green on this version joined with main.
- An error in the late look, run as a real process with a real timer and the real wiring: without the catch the process ends with an uncaught exception, exit 1; with it there is one warning and the process goes on. It has not been seen on a live server.
- Not proven yet: a finished trial on the live server.

### Constitutional review

The trial itself was checked before the catch in the timer was joined to it; five points. None names a harm of the act; two are answered by a measurement.

- "Ten trials a day come from a schedule, not from a measured limit." True. It is a floor for the working agents: each trial costs one of them a turn. Forty trials are wanted, so ten a day end the series in four days. A budget that schedules by load would be more machinery for a series that ends.
- "The rest of 75 seconds is fixed." True, and simple. It covers the token ledger, which is read once a minute. A session that is ready sooner is looked at a little later; a silent trial loses nothing by that.
- "One second look after two seconds has no measured basis." Half true. In the three real cases the note stood in the file at the moment the turn ended. The second look is only for the rare other case; if it fails, the trial ends as before and the record says so.
- "Only the last 4 MB of the file are read." True. The note is read at the end of the very turn that wrote it, so it stands at the end of the file. The three real notes had at most 13,642 characters.
- "The new reader is tested with made-up lines." True for the test cases, because real notes hold private words. Outside the tests the three real conversation files were read by the same conditions; all three notes were found whole and pass the real parser and checker.
The catch in the timer was checked on its own before it was joined to this change; two points, both taken up.

- "The text says it never happened; reading the program cannot show that." Right. The text now says that it has not been seen on a live server.
- "Only a unit test, no run that shows the server surviving." Taken up: the failure was run as a real process with a real timer and the real wiring, once without the catch and once with it.

### Class-Closure Declaration

unbounded-self-action: n/a. No loop, attempt, schedule or call is added.

### Second-pass review

**Reviewer:** Ladder Operations

Read by two who did not write it: Ladder Operations and No Security Stalls. Both passed the code of this version. Ladder Operations named three limits, which stand under 2, and one sentence that said too much; it is corrected. The daily number was added after its first reading and read again.
Ladder Operations also read the catch in the timer afterwards, and passed it.

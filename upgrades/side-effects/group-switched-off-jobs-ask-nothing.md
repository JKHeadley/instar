# Side-Effects Review — Group: switched-off jobs ask nothing, and doubled and unused code goes

**Version / slug:** `group-switched-off-jobs-ask-nothing`

**Change class:** correction — corrects: observed: on 26 December 2026, 40 open "Review missed job" notices were for jobs that were switched off; on 26 December 2026 the setup of Telegram stood twice in the code, word for word; on 26 December 2026 a script that is started by hand held three steps that nothing called — surface: the notice "Review missed job" for a job that is switched off and the Telegram step of the Codex and the Gemini setup and a script for developers

1. **Harm, one per member:** (1) A job that is switched off still asked the person to review a missed run. On 26 December 2026, 40 open notices were for switched-off jobs, and those 40 had been raised 272 times since 3 December. Nothing in them could be acted on, and they hid the ones that matter. (2) The setup of Telegram stood twice in the code, word for word, once for the Codex wizard and once for the Gemini wizard. A repair made in one only would have left the other behind. No such fault is known today. (3) The script that tries decisions in documents with a real browser held three steps that nothing called: pairing the phone of a member, marking a phrase, and writing a comment on the page. Whoever reads the script could believe that these cases are checked. They are not.
2. **Smallest change:** (1) The pass that repeats these notices every five minutes closes the notice of a switched-off job, the way it already does after a success, and does not raise it again. (2) The five functions move unchanged into one file, and both wizards use it: 409 lines go, 207 come. (3) The three functions go, 56 lines.
3. **Left out:** (1) Jobs that wait behind a gate, and the way missed runs are found. The record of the missed run stays: when the job is switched on again, the question comes back. (2) The order of the browser route and the typed route, the requests to Telegram, the stored format, the other wizards and every sign-in. (3) Every step the script runs, what it checks and what it records. The check of comments is still missing there.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A job that is switched off no longer asks for a review of a missed run | group-switched-off-jobs-ask-nothing.md | upgrades/side-effects/switched-off-jobs-ask-nothing.eli16.md |
| Every question, request and stored value stays | group-switched-off-jobs-ask-nothing.md | upgrades/side-effects/switched-off-jobs-ask-nothing.eli16.md |
| A script no longer looks as if it checked more than it does | group-switched-off-jobs-ask-nothing.md | upgrades/side-effects/switched-off-jobs-ask-nothing.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each is one small correction, and all were seen on 26 December 2026. One test run serves them. Each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A person who switched a job off and still wants to run the missed one by hand is no longer reminded of it. Switching the job on brings the question back.
2. **Under-block:** A job that is on but waits behind a gate still gets the notice. The script still does not check comments; it only no longer looks as if it did.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. If the notice cannot be closed, the pass logs it and tries again five minutes later, as before. Catch-up after the next move of the lead works as before. Both wizards call the same five functions, with the same questions in the same order. Nothing called the three functions.
6. **External surfaces:** the list of notices, for switched-off jobs only: open ones are closed with the reason "Job is switched off", new ones do not come; the Telegram step of the two wizards asks as before; nothing a person sees.
7. **Multi-machine posture:** each machine closes only the notices it holds itself. The setup and the script run on the machine where they are started.
8. **Rollback cost:** revert the commit, or one member's files. No data is converted; the notices come back by themselves.

## Framework generality

The scheduler and the script are the same for claude-code, codex-cli and gemini-cli. The setup wizards for codex-cli and gemini-cli now share their Telegram step; the one for claude-code is not touched.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The switched-off job: exactly the one planned case fails on the old code; with the change 1075 unit, 113 integration and 172 end-to-end cases pass, joined with main
- The Telegram setup: a removal, so no test can fail before it; joined with main all 441 cases of the 27 named files pass (439 unit, 2 integration), none skipped.
- The script: a removal, so no test can fail before it; joined with main all 60 cases of the 9 named files pass (49 unit, 9 integration, 2 end to end), none skipped

## 6b. Operator-surface quality

No new button and no page. A closed notice carries the reason that the job is switched off.

## 6c. Delight the user

Only what can be acted on is asked.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The existing five-minute pass raises fewer notices.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked for each change on 26 December 2026 (the Telegram setup twice), every run completed; every point is answered in the member's record: three points, each answered in its record; the code stayed, one possible point for the Telegram setup, answered in the text; its second run had none, no point for the script.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: No missed-job notice for a switched-off job

- **Harm:** A job that is switched off still asks the person to review a missed run. On 26 December 2026, 40 open notices were for switched-off jobs, and those 40 had been raised 272 times since 3 December. Nothing in them can be acted on, and they hide the ones that matter.
- **Smallest change:** The pass that repeats these notices every five minutes closes the notice of a switched-off job, the way it already does after a success, and does not raise it again.
- **Left out on purpose:** No new setting. Jobs that wait behind a gate are not touched, and neither is the way missed runs are found. The record of the missed run stays: when the job is switched on again, the question comes back, also for an old missed run.

### Summary of the change

retryUnresolvedCatchUpNotices in the scheduler repeats a notice only when the job is switched on. Otherwise it takes the branch that already closes the notice after a success, with the reason "Job is switched off".

### Decision-point inventory

One: is the job switched on? Yes: ask as before. No: close the notice.

### 1. Over-block

A person who switched a job off and still wants to run the missed one by hand is no longer reminded of it. The record of the missed run stays: switching the job on brings the question back, also for a run missed long ago, and it goes by itself with the next successful run.

### 2. Under-block

A job that is on but waits behind a gate still gets the notice. Three such jobs were seen; whether they should be asked about is another question.

### 3. Level-of-abstraction fit

Simplest sound route: the one pass that repeats the notice also ends it.

### Framework generality

The scheduler is the same for every agent framework; the change does not look at what runs the job.

### 4. Signal and authority

It is a plain fact, the switch of the job, and decides only whether a notice stands. No job is started or stopped. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment and no model call. The switch is read, not guessed.

### 5. Interactions

If the notice cannot be closed, the pass logs it and tries again five minutes later, as before. The record of the missed run is not touched, so catch-up after the next move of the lead works as before. A notice marked as sticky stays, by the existing rule.

### 6. External surfaces

The list of notices, for switched-off jobs only: open ones are closed, new ones do not come. For all other jobs nothing changes.

### 6b. Operator-surface quality

No page or form is touched. The person sees fewer notices; a closed one carries the reason "Job is switched off".

### 7. Multi-machine posture

Each computer closes the notices it holds itself, by the job list it has loaded. Nothing is sent to another one.

### 8. Rollback cost

Revert the commit. No migration or state repair. LIVE: on with the installation.

### Conclusion

The list of notices holds only what can be acted on. One test holds both sides: for a switched-off job nothing is sent, both notice keys are closed with the reason and the sent mark is gone; the same job switched on is asked about once.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; the existing five-minute pass raises fewer notices.

### Evidence pointers

tests/unit/promotion-catch-up.test.ts. One test holds both sides: for a switched-off job nothing is sent, both notice keys are closed with the reason and the sent mark is gone; the same job switched on is asked about once.

### Seen before

- **Searched:** every place that raises or closes this notice.
- **Found:** one function raises it. A missed run is recorded only for jobs that are on; the five-minute pass went through all jobs, also those switched off later. The same pass already closes the notice after a success.
- **Changed:** that pass, by one condition. No second way to close a notice was built.

### Constitution check

One completed run, three possible points, each answered here; the code stays.

- **No unbounded loops (closing is tried again every five minutes):** the pass and its pace exist already and are not changed. A try is one look at a list in memory and does nothing when no notice is open. A failed one costs nothing and sends nothing, so a breaker would guard no harm.
- **Cross-machine coherence (a computer with an old job list could close a notice that is wanted again):** each computer closes only the notices it raised itself, from the same list by which it raised them. If its list is behind, the record of the missed run stays, and the question comes back in the pass after the list is read again.
- **Live proof before done (only a unit test):** right, and not claimed here. After the installation the open notices of switched-off jobs are counted once on the running agent, within ten minutes. The return of the question after switching on is held by the test.

### Second-pass review

**Reviewer:** No Security Stalls

Read by a session that did not write it (No Security Stalls), on the code of head 3ee4549c, the same changed lines as 50ce1f56 on the later base: PASS. Every place that raises this notice was read: the search for missed runs only looks at jobs that are on, so the five-minute repeat was the one way a switched-off job got it. The clearing branch costs the same as after a success and does nothing when no notice is open. After the installation the notices of switched-off jobs are counted once, within ten minutes.

Tier 1. Runtime file: src/scheduler/JobScheduler.ts. Test file: tests/unit/promotion-catch-up.test.ts.

- **Harm removed.** A job that is switched off still asks the person to review a missed run. On 26 December 2026, 40 open notices were for switched-off jobs, and those 40 had been raised 272 times since 3 December. Nothing in them can be acted on, and they hide the ones that matter.
- **Smallest change.** The pass that repeats these notices every five minutes closes the notice of a switched-off job, the way it already does after a success, and does not raise it again.
- **Left out on purpose.** No new setting. Jobs that wait behind a gate are not touched, and neither is the way missed runs are found. The record of the missed run stays: when the job is switched on again, the question comes back, also for an old missed run.
- **Over-block.** A person who switched a job off and still wants to run the missed one by hand is no longer reminded of it. The record of the missed run stays: switching the job on brings the question back, also for a run missed long ago, and it goes by itself with the next successful run.
- **Under-block.** A job that is on but waits behind a gate still gets the notice. Three such jobs were seen; whether they should be asked about is another question.
- **Failure.** If the notice cannot be closed, the pass logs it and tries again five minutes later, as before.
- **Does the server wait?** No. One look at a value already in memory.
- **Layer and authority.** It is a plain fact, the switch of the job, and decides only whether a notice stands. No job is started or stopped. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer closes the notices it holds itself, by the job list it has loaded. Nothing is sent to another one.
- **External surfaces.** The list of notices, for switched-off jobs only: open ones are closed, new ones do not come. For all other jobs nothing changes.
- **Rollback.** Revert the commit. The notices come back by themselves.

### Seen before

- **Searched:** every place that raises or closes this notice.
- **Found:** one function raises it. A missed run is recorded only for jobs that are on; the five-minute pass went through all jobs, also those switched off later. The same pass already closes the notice after a success.
- **Changed:** that pass, by one condition. No second way to close a notice was built.

### Constitution check

One completed run, three possible points, each answered here; the code stays.

- **No unbounded loops (closing is tried again every five minutes):** the pass and its pace exist already and are not changed. A try is one look at a list in memory and does nothing when no notice is open. A failed one costs nothing and sends nothing, so a breaker would guard no harm.
- **Cross-machine coherence (a computer with an old job list could close a notice that is wanted again):** each computer closes only the notices it raised itself, from the same list by which it raised them. If its list is behind, the record of the missed run stays, and the question comes back in the pass after the list is read again.
- **Live proof before done (only a unit test):** right, and not claimed here. After the installation the open notices of switched-off jobs are counted once on the running agent, within ten minutes. The return of the question after switching on is held by the test.

### Framework generality

The scheduler is the same for every agent framework; the change does not look at what runs the job.

## Member: The Codex and the Gemini wizard share one Telegram setup

- **Harm:** the setup of Telegram stood twice in the code, word for word, once in the Codex wizard and once in the Gemini wizard. A repair had to be made in both, and a repair made in one only would have left the other behind. No such fault is known today.
- **Smallest change:** the five functions move unchanged into one file, and both wizards use it. 409 lines go, 207 stay.
- **Left out on purpose:** the order in which the browser route and the typed route are tried, the way requests reach Telegram, the stored format, the other wizards and every sign-in.

### Summary of the change

A pure move: five functions from two files into one, two tests follow them. Tier 1.

### Decision-point inventory

None. No decision is added, moved or removed.

### 1. Over-block

None. No check is added or tightened.

### 2. Under-block

None. No check is removed or loosened.

### 3. Level-of-abstraction fit

Simplest sound route: one shared file beside the two wizards that use it, not a general setup library.

### Framework generality

Codex and Gemini use the same setup from now on. Claude Code sets Telegram up in its own guided conversation and is not touched.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A test that reads the Codex wizard as text looks for the call, not for the function, and still finds it. The list of files that may name a forum topic call keeps its entry, because the example text stays in the Codex wizard.

### 6. External surfaces

None new. The same two requests go to Telegram, through the same single door for outgoing requests.

### 7. Multi-machine posture

Nothing is stored, sent or replicated in a new way. Each machine runs the same code as before. Team: who may see, change or share something stays as it is, for the owner and for every member; private things stay private by default.

### 8. Rollback cost

Revert the change. Nothing stored has to be repaired.

### Conclusion

A repair of the Telegram setup now reaches both wizards. Every removed line of both copies was found again in the shared file, apart from comments and two signatures. Eighteen comparisons of the old and the new setup, with invented input and no network, gave the same result.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, loop or automatic action is added.

### Evidence pointers

tests/unit/wizard-telegram-native.test.ts, tests/unit/setup-gemini-driver.test.ts. Every removed line of both copies was found again in the shared file, apart from comments and two signatures. Eighteen comparisons of the old and the new setup, with invented input and no network, gave the same result.

### Seen before

- **Searched:** both wizards, every caller of the moved functions, the tests that read the wizard files as text, and the lists that name these files.
- **Found:** the bodies are equal. Only the type of one parameter and a comment differ; the shared function asks only for the project folder, which is all it uses.
- **Extend:** the existing setup is kept and shared, no new one is written.

### Constitution check

Two completed runs on 26 December 2026, 113 standards each, one possible point (team posture), answered in the text; the code stays.

- **The team is not named.** True. The record now says that who may see, change or share something stays as it is. The repeated run had no point.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole difference on 26 December 2026.

**Verdict:** PASS on the code

1. Both old copies and the shared one were compared line by line: the running lines are the same in all three. Only comments and the type of one parameter differ.
2. No behaviour changes.
3. Asked for by the reader and looked at: the list that counts framework names in each file keeps one for each wizard, and the new file does not appear in it.
4. No failing run is planned, because it is a removal.

Tier 1. Runtime file: src/commands/setup-wizard/native-input.ts (new), src/commands/setup-wizard/codex-driver.ts, src/commands/setup-wizard/gemini-driver.ts. Test file: tests/unit/wizard-telegram-native.test.ts, tests/unit/setup-gemini-driver.test.ts.

- **Harm removed.** The setup of Telegram stood twice in the code, word for word, once in the Codex wizard and once in the Gemini wizard. A repair had to be made in both, and a repair made in one only would have left the other behind. No such fault is known today.
- **Smallest change.** The five functions move unchanged into one file, and both wizards use it. 409 lines go, 207 stay.
- **Left out on purpose.** The order in which the browser route and the typed route are tried, the way requests reach Telegram, the stored format, the other wizards and every sign-in.
- **Over-block and under-block.** Over-block: none, no check is added or tightened. Under-block: none, no check is removed or loosened.
- **Failure.** The setup fails and reports exactly as before. The one new way to fail is a release without the shared file; its presence in the compiled output is checked.
- **Does the server wait?** None. No new work at run time.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Nothing is stored, sent or replicated in a new way. Each machine runs the same code as before. Team: who may see, change or share something stays as it is, for the owner and for every member; private things stay private by default.
- **External surfaces.** None new. The same two requests go to Telegram, through the same single door for outgoing requests.
- **Rollback.** Revert the change. Nothing stored has to be repaired.
- LIVE: on with the installation; no setting.

### Seen before

- **Searched:** both wizards, every caller of the moved functions, the tests that read the wizard files as text, and the lists that name these files.
- **Found:** the bodies are equal. Only the type of one parameter and a comment differ; the shared function asks only for the project folder, which is all it uses.
- **Extend:** the existing setup is kept and shared, no new one is written.

### Constitution check

Two completed runs on 26 December 2026, 113 standards each, one possible point (team posture), answered in the text; the code stays.

- **The team is not named.** True. The record now says that who may see, change or share something stays as it is. The repeated run had no point.

### Framework generality

Codex and Gemini use the same setup from now on. Claude Code sets Telegram up in its own guided conversation and is not touched.

## Member: Three unused functions leave a script

- **Harm:** the script that checks decisions in documents with a real browser held three steps that nothing called: pairing the phone of a member, marking a phrase, and writing a comment on the page. Whoever reads the script could believe that these cases are checked. They are not.
- **Smallest change:** the three functions go. 56 lines.
- **Left out on purpose:** every step the script runs, what it checks and what it records, and the check of comments, which this script does not do.

### Summary of the change

Three uncalled private functions go from a hand-started script. Tier 1.

### Decision-point inventory

None. No decision is added, moved or removed.

### 1. Over-block

None. No check is added or tightened.

### 2. Under-block

None. No check is removed or loosened.

### 3. Level-of-abstraction fit

Simplest sound route: the script itself; nothing outside knew the functions.

### Framework generality

No difference between frameworks beyond what is named above.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

None. No other file imports the script.

### 6. External surfaces

None. The script is not part of the running product.

### 7. Multi-machine posture

Nothing is stored, sent or replicated in a new way. Each machine runs the same code as before. Team: who may see, change or share something stays as it is, for the owner and for every member; private things stay private by default.

### 8. Rollback cost

Revert the change. Nothing stored has to be repaired.

### Conclusion

The script shows only the steps it really takes. The two functions for marking and commenting used each other and nothing else used them; the third had no use at all.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, loop or automatic action is added.

### Evidence pointers

tests/unit/documents-live-proof-lib.test.ts, tests/unit/documents-decisions.test.ts, tests/integration/documents-decisions.test.ts, tests/e2e/documents-decisions-alive.test.ts (existing, unchanged). The two functions for marking and commenting used each other and nothing else used them; the third had no use at all.

### Seen before

- **Searched:** the script for the three names, and the project for files that import the script.
- **Found:** the names stand only where they are defined, or in each other. No file imports the script.
- **Extend:** nothing is written new.

### Constitution check

One completed run on 26 December 2026, 113 standards, no point.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the whole difference on 26 December 2026.

**Verdict:** PASS on the code

1. Three private functions of a script that is started by hand. None of their names is left in the file, and no other file imports the script.
2. Everything they used is still used elsewhere in the script, so nothing is left over.
3. No behaviour changes.

Tier 1. Runtime file: none; scripts/document-decisions-live-proof.ts, started by hand. Test file: tests/unit/documents-live-proof-lib.test.ts, tests/unit/documents-decisions.test.ts, tests/integration/documents-decisions.test.ts, tests/e2e/documents-decisions-alive.test.ts (existing, unchanged).

- **Harm removed.** The script that checks decisions in documents with a real browser held three steps that nothing called: pairing the phone of a member, marking a phrase, and writing a comment on the page. Whoever reads the script could believe that these cases are checked. They are not.
- **Smallest change.** The three functions go. 56 lines.
- **Left out on purpose.** Every step the script runs, what it checks and what it records, and the check of comments, which this script does not do.
- **Over-block and under-block.** Over-block: none, no check is added or tightened. Under-block: none, no check is removed or loosened.
- **Failure.** Nothing that runs in the product can fail. The script reports a failed step as before.
- **Does the server wait?** None. No new work at run time.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Nothing is stored, sent or replicated in a new way. Each machine runs the same code as before. Team: who may see, change or share something stays as it is, for the owner and for every member; private things stay private by default.
- **External surfaces.** None. The script is not part of the running product.
- **Rollback.** Revert the change. Nothing stored has to be repaired.
- LIVE: on with the installation; no setting.

### Seen before

- **Searched:** the script for the three names, and the project for files that import the script.
- **Found:** the names stand only where they are defined, or in each other. No file imports the script.
- **Extend:** nothing is written new.

### Constitution check

One completed run on 26 December 2026, 113 standards, no point.

### Framework generality

No difference between frameworks beyond what is named above.

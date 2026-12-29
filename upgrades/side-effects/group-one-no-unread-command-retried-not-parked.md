# Side-Effects Review — Group: one valid no to an unread command, and a retried project is not called parked

**Version / slug:** `group-one-no-unread-command-retried-not-parked`

**Change class:** correction — corrects: observed: on 28 December 2026 the hook for permission questions wrote two answers into one output and running sessions stood still, and a project that was started again by itself stood on the list of the owner as parked while its own detail view said that it was not — surface: running Claude Code sessions and the list of projects of the Chief of Staff

1. **Harm, one per member:** (1) The hook that should answer permission questions wrote its yes twice. Two answers in one output are not valid, so the question stayed open and the session stood still for up to two minutes each time, with nobody told why. (2) A stalled project that Project Momentum follows is started again by itself and is never parked. The list did not get what Momentum had found, counted four starts and called the project parked. Seen on 28 December 2026: such a row asked the owner to unpark or close a project that needed nothing.
2. **Smallest change:** (1) The hook gives one valid answer, and only to one question: a shell command that Claude Code could not read safely, in a session that skips prompts. The answer is no, with the request to describe the intended action. LIVE: on with the installation. (2) One more field in the reading that the list already uses. LIVE: on with the installation.
3. **Left out:** (1) The part that recognises such questions on the screen gets a change of its own. Every other question stays undecided by the hook. (2) When a project is parked, how often it is started again, the weekly limit and every word on the page.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A command that Claude Code could not read safely gets one valid no at once | group-one-no-unread-command-retried-not-parked.md | upgrades/side-effects/one-no-unread-command-retried-not-parked.eli16.md |
| The list of projects no longer calls a project parked that is being tried again | group-one-no-unread-command-retried-not-parked.md | upgrades/side-effects/one-no-unread-command-retried-not-parked.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one gives a permission question a single valid answer, and one keeps a project that is being tried again off the list of parked ones, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the hook a revert does, with the next update. For the list a revert does.

## Side-effects questions

1. **Over-block:** A harmless command that Claude Code cannot read is refused too; the session can write it in a simpler way. None known. A project that has really stopped still stands there.
2. **Under-block:** If the hook cannot read its input, it writes nothing, and Claude Code goes on as if there were no hook. If the reading is not complete, the list behaves as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The hook loses the right to say yes and may say no to one question only. The list only shows; it starts nothing and parks nothing. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The guards that run before a command are not touched; they still refuse what they refused. The list and the detail view now use the same finding of Momentum.
6. **External surfaces:** Running Claude Code sessions; The list of projects behind the console and the rows under Needs you; the fields of the answer stay the same.
7. **Multi-machine posture:** Each machine writes the hook for its own agents with the update. Each machine answers from its own journals; an older machine goes on showing such a project as parked in its own list.
8. **Rollback cost:** revert the commit, or one member's files. The next update writes the old hook again. The old list comes back.

## Framework generality

Only claude-code asks this question through a hook; codex-cli and gemini-cli behave as before. The list does not depend on which program runs a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The permission hook, on 28 December 2026: exactly the two planned cases fail without the change, and all pass with it.
- The list of projects, on 28 December 2026: exactly the four planned cases fail without the change, and all pass with it.

## 6b. Operator-surface quality

No page changes. The page itself is not changed; the list has one row less.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Nothing repeats; the hook answers once. Nothing is started or parked by it.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The text of the hook stood twice; now both places take the same one. The detail view knew the finding, and the list did not.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the permission hook; one run for the list of projects), every run completed; every point is answered in the member's record: One completed run for the permission hook on 28 December 2026 with three points, all are answered in its record, One completed run for the list of projects on 28 December 2026 with four points, all are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: One valid no to a command that could not be read

- **Harm:** the hook that should answer permission questions wrote its yes twice. Two answers in one output are not valid, so the question stayed open and the session stood still, for up to two minutes each time, with nobody told why.
- **Smallest change:** the hook gives one valid answer, and only to one question: a shell command that Claude Code could not read safely, in a session that skips prompts. The answer is no, with the request to describe the intended action. Everything else it leaves undecided.
- **Left out on purpose:** nothing is left open by this change. The part that recognises such questions on the screen gets a change of its own, ordered for 30 December.

### Summary of the change

getAutoApprovePermissionsHook() holds the only text of the hook; init.ts takes it through getHookContent. The hook reads its input once, at the end or after two seconds, whichever comes first. It answers with behavior deny when hook_event_name is PermissionRequest, tool_name is Bash, permission_mode is bypassPermissions and permission_suggestions is an empty list. In every other case it exits without output. The file keeps its name, because the settings of every agent point to it.

### Decision-point inventory

The hook loses the right to say yes. It gets the right to say no to one question. The guards before a command are unchanged.

### 1. Over-block

Harmless commands that Claude Code cannot read are refused. It would have asked about them anyway.

### 2. Under-block

The four fields were read with Claude Code 2.1.358. If a later version names them differently, the hook writes nothing and the question closes by itself with a no.

### 3. Level-of-abstraction fit

Simplest sound route: the hook Claude Code calls for this question, so the answer goes where the question was asked.

### Framework generality

Only claude-code asks this question through a hook. codex-cli and gemini-cli do not use it and behave as before.

### 4. Signal and authority

The hook loses the right to say yes to every question. It may say no to one question only. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The helper for stuck messages no longer presses a key on such a question. The rules in the settings still let helpers of a session use ordinary tools without a question.

### 6. External surfaces

Running Claude Code sessions.

### 7. Multi-machine posture

Each machine writes the hook for its own agents with the update. Nothing is stored or shared.

### 8. Rollback cost

Revert the commit; the next update writes the old hook again. Nothing is stored.

### Conclusion

One question gets one valid no. The hook never says yes and leaves all other questions to Claude Code. On the code before this change, both new cases fail: the output of the hook holds two answers where one is allowed, and it says yes to every question. The first case already fails while the output is read, because two answers behind one another are not readable.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The question ends at once, and the session goes on with what it was told.

### Evidence pointers

tests/unit/permission-question-hook.test.ts (new). On the code before this change, both new cases fail: the output of the hook holds two answers where one is allowed, and it says yes to every question. The first case already fails while the output is read, because two answers behind one another are not readable.

### Seen before

- **Searched:** every place that writes this hook, and every reader of permission questions.
- **Found:** the text of the hook stood twice, once for new agents and once for updates. Now both take the same one.
- **Differs:** the guards that run before a command are not touched; they still refuse what they refused.
- **Same line of work:** the rules that let helpers of a session use ordinary tools stand in the settings and stay as they are.

### Constitution check

The check was completed on this record on 28 December 2026, against 113 standards. The run named three points.

- **Four fields decide alone, also about a harmless command.** Kept. The match is exact: all four fields must be there with one value each, and a missing one leaves the question undecided. The answer can only be a no. It is given where Claude Code itself says that it cannot judge the command, and without an answer Claude Code says no as well, only later. The session is told and can say what it meant.
- **The limit of two seconds could cut off a slow question.** Kept; the limit was there before. Input that is not complete after two seconds cannot be read, so the hook writes nothing. The question then stays with Claude Code, which closed it with a no after two minutes in a trial.
- **The proof stood only on a test of the hook.** The paper now says more clearly what was tried in a running session of Claude Code 2.1.358: the question came, the no was accepted, the command did not run, and the session described its intention and went on. Without the change, the same question stood open for two minutes in a second session.

**Simplest route.** The hook existed and is called for every such question, so only its answer changes. Taking the hook away would also end the wrong answer, but each question would hold the session for two minutes and nobody would be told what the command was for.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** PASS on the code

- The rule is narrow: one answer, only when all four fields are there, and never a yes. New agents and updates share one text.
- The reader looked for a question of our own that this no could hit. None of our hooks asks one.
- Three old comments still said that the hook approves everything. They were corrected, and the reader compared the new head.
- Before the code was read, echo-identity-and-security-levels had decided the rule and the sentence. It asked that a missing field counts as undecided; a case holds that.

Tier 1. Runtime file: src/core/PostUpdateMigrator.ts, src/commands/init.ts. Test file: tests/unit/permission-question-hook.test.ts (new).

- **Harm removed.** The hook that should answer permission questions wrote its yes twice. Two answers in one output are not valid, so the question stayed open and the session stood still, for up to two minutes each time, with nobody told why.
- **Smallest change.** The hook gives one valid answer, and only to one question: a shell command that Claude Code could not read safely, in a session that skips prompts. The answer is no, with the request to describe the intended action. Everything else it leaves undecided.
- **Left out on purpose.** Nothing is left open by this change. The part that recognises such questions on the screen gets a change of its own, ordered for 30 December.
- **Over-block and under-block.** A harmless command that Claude Code cannot read is refused too. The session then says what it meant and can write the command in a simpler way.
- **Failure.** If the hook cannot read its input, it writes nothing, and Claude Code goes on as if there were no hook. In a trial with 2.1.358 the open question then closed by itself after two minutes, with a no.
- **Does the server wait?** No new wait. If the input of the hook does not end, it decides after two seconds, as before.
- **Layer and authority.** The hook loses the right to say yes to every question. It may say no to one question only. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine writes the hook for its own agents with the update. Nothing is stored or shared.
- **External surfaces.** Running Claude Code sessions.
- **Rollback.** Revert the commit; the next update writes the old hook again. Nothing is stored.
- LIVE: on with the installation; no setting is needed.

### Seen before

- **Searched:** every place that writes this hook, and every reader of permission questions.
- **Found:** the text of the hook stood twice, once for new agents and once for updates. Now both take the same one.
- **Differs:** the guards that run before a command are not touched; they still refuse what they refused.
- **Same line of work:** the rules that let helpers of a session use ordinary tools stand in the settings and stay as they are.

### Constitution check

The check was completed on this record on 28 December 2026, against 113 standards. The run named three points.

- **Four fields decide alone, also about a harmless command.** Kept. The match is exact: all four fields must be there with one value each, and a missing one leaves the question undecided. The answer can only be a no. It is given where Claude Code itself says that it cannot judge the command, and without an answer Claude Code says no as well, only later. The session is told and can say what it meant.
- **The limit of two seconds could cut off a slow question.** Kept; the limit was there before. Input that is not complete after two seconds cannot be read, so the hook writes nothing. The question then stays with Claude Code, which closed it with a no after two minutes in a trial.
- **The proof stood only on a test of the hook.** The paper now says more clearly what was tried in a running session of Claude Code 2.1.358: the question came, the no was accepted, the command did not run, and the session described its intention and went on. Without the change, the same question stood open for two minutes in a second session.

**Simplest route.** The hook existed and is called for every such question, so only its answer changes. Taking the hook away would also end the wrong answer, but each question would hold the session for two minutes and nobody would be told what the command was for.

### Framework generality

Only claude-code asks this question through a hook. codex-cli and gemini-cli do not use it and behave as before.

## Member: A project that is tried again is not listed as parked

- **Harm:** a stalled project that Project Momentum follows is started again by itself and is never parked. The detail view knew that. The list did not get what Momentum had found, counted four starts and called the project parked. Seen on 28 December 2026: such a row asked the owner to unpark or close a project that needed nothing.
- **Smallest change:** one more field in the reading that the list already uses. No new reading, address, setting or service.
- **Left out on purpose:** when a project is parked, how often it is started again, the weekly limit and every word on the page. Projects that Momentum does not follow are judged exactly as before.

### Summary of the change

The worker that reads the journals for the list now also works out what Momentum last found for each followed project, with the function the detail view uses. ChiefOfStaffLoop.dashboardSnapshot gives each project its own finding and lets a stall count for 15 minutes.

### Decision-point inventory

Whether the list calls a project parked: the rule is unchanged, only its missing input is there.

### 1. Over-block

If the reading of the Momentum journal is not complete, a project that is tried again can still be called parked, as before.

### 2. Under-block

A project that Momentum follows and that never gets anywhere is not called parked, however often it is started. That is the rule of an earlier change; the list now follows it too.

### 3. Level-of-abstraction fit

Simplest sound route: the reading behind the list, so the list, the page and the rows under Needs you follow by themselves.

### Framework generality

The Chief of Staff follows projects and starts them again when they stand still. The console shows them in a list, and each one in a detail view. The list does not depend on which program runs a session.

### 4. Signal and authority

None is added. The change starts nothing, parks nothing and lifts no park. It corrects what is shown. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

An earlier change made followed projects retry instead of park. This one brings that rule into the list. The two share one function for the finding.

### 6. External surfaces

The list of projects behind the console and the rows under Needs you made from it. The fields of the answer stay the same.

### 7. Multi-machine posture

Each machine answers from its own journals, which hold the records of the other machines too. Nothing new is sent between machines. An older machine goes on showing such a project as parked in its own list.

### 8. Rollback cost

Reverting the commit brings back the old list. Nothing is stored, so nothing is left over.

### Conclusion

Two views of one project must not disagree. Now both read the same finding. To be looked at after the installation: for every project that Momentum follows, the list and the detail view are read once beside each other and must agree about parked. No row under Needs you may name a project whose detail view says that it is not parked.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The list acts on nothing. Starts and their limits are decided elsewhere and are not touched.

### Evidence pointers

tests/unit/ChiefOfStaffDashboardJournal.test.ts, tests/unit/chief-of-staff-fold-once.test.ts. To be looked at after the installation: for every project that Momentum follows, the list and the detail view are read once beside each other and must agree about parked. No row under Needs you may name a project whose detail view says that it is not parked.

### Seen before

- **What one sees:** the row that says a project is parked is gone when that project is being tried again. The list and the detail view give the same answer.
- **Each project gets only its own finding.** What was found for one never counts for another.
- **A project that Momentum does not follow** stays parked after too many starts, and its row stays.
- **If the reading is not complete,** the list behaves as it did before this change.
- **How old it can get:** never older than the journal the list was read from. A new record leads to a new reading, and the list is worked out again after 10 seconds at the latest. A finding “stalled” counts for 15 minutes, as in the detail view.
- **What can still differ:** a wait that runs out by the clock alone shows in the list only with the next record. It cannot change whether a project counts as parked.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 28 December 2026, against 113 standards. The run named four points; all are answered here.

- **An incomplete reading still leads to “parked”.** That is so, and it was so before. Then the list does not know whether Momentum follows the project at all, and the rule for projects that are not followed applies. Hiding the row on a guess would hide projects that have really stopped. An incomplete reading is not kept, so the next look reads again.
- **Why 15 minutes.** The number is not new. It is the time for which Momentum itself trusts a finding before it starts a project again, and the detail view uses it. A second number in the list would bring back the disagreement that this change removes. A project that was started and then has no fresh finding stays “being tried again” in both views; the time matters only when no start has arrived.
- **Proof on the real page.** The cases run the real list, the real detail view and the real code for the rows over the same records. The page itself is not changed. Whether a real list agrees with its detail views can only be seen with the installed version.
- **The look after the installation.** It has an owner and a place: Claude Builder One makes it on the first day with this version and has entered it on the list of owed looks.

### Second-pass review

**Reviewer:** echo-no-security-stalls, not the author
**Verdict:** CODE PASS on 28 December 2026, by reading; read on b6f19f51b91f9dbe7781c1eeef79fde3e1169d3d

- The list and the detail view use the same function over the same kind of reading. Each project gets only its own finding.
- Without a whole reading the list is as before.
- The fifteen minutes are right: the reading is kept while the journal is quiet, the clock is not.
- One number was asked for and measured by the author on a copy of two real journals: one reading took about 60 ms before and about 60 ms after. One project was followed there; each further one costs less than 2 ms. The time limit is 10 seconds.
- The meaning was read by echo-needs-you-only-real-asks, not the author, on the same head: a followed project leaves the owner's list, one that is not followed keeps its row, and a changed head comes back only if the owner would see something else.

Tier 1. Runtime file: src/core/ChiefOfStaffDashboardJournal.ts, src/core/ChiefOfStaffLoop.ts. Test file: tests/unit/ChiefOfStaffDashboardJournal.test.ts, tests/unit/chief-of-staff-fold-once.test.ts.

- **Harm removed.** A stalled project that Project Momentum follows is started again by itself and is never parked. The detail view knew that. The list did not get what Momentum had found, counted four starts and called the project parked. Seen on 28 December 2026: such a row asked the owner to unpark or close a project that needed nothing.
- **Smallest change.** One more field in the reading that the list already uses. No new reading, address, setting or service.
- **Left out on purpose.** When a project is parked, how often it is started again, the weekly limit and every word on the page. Projects that Momentum does not follow are judged exactly as before.
- **Over-block and under-block.** Over-block and under-block: which projects the list calls parked.
- **Failure.** If the reading fails or takes too long, the list reports that it could not be read, as before. A missing finding changes nothing.
- **Does the server wait?** Nobody waits longer. The reading behind the list runs in its own worker, outside the main thread of the server. On a copy of two real journals it took about 60 ms before and about 60 ms after.
- **Layer and authority.** None is added. The change starts nothing, parks nothing and lifts no park. It corrects what is shown. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine answers from its own journals, which hold the records of the other machines too. Nothing new is sent between machines. An older machine goes on showing such a project as parked in its own list.
- **External surfaces.** The list of projects behind the console and the rows under Needs you made from it. The fields of the answer stay the same.
- **Rollback.** Reverting the commit brings back the old list. Nothing is stored, so nothing is left over.
- LIVE: on with the installation

### Seen before

- **What one sees:** the row that says a project is parked is gone when that project is being tried again. The list and the detail view give the same answer.
- **Each project gets only its own finding.** What was found for one never counts for another.
- **A project that Momentum does not follow** stays parked after too many starts, and its row stays.
- **If the reading is not complete,** the list behaves as it did before this change.
- **How old it can get:** never older than the journal the list was read from. A new record leads to a new reading, and the list is worked out again after 10 seconds at the latest. A finding “stalled” counts for 15 minutes, as in the detail view.
- **What can still differ:** a wait that runs out by the clock alone shows in the list only with the next record. It cannot change whether a project counts as parked.
- **What the owner has to do:** nothing.

### Constitution check

The check was completed in one run on this record on 28 December 2026, against 113 standards. The run named four points; all are answered here.

- **An incomplete reading still leads to “parked”.** That is so, and it was so before. Then the list does not know whether Momentum follows the project at all, and the rule for projects that are not followed applies. Hiding the row on a guess would hide projects that have really stopped. An incomplete reading is not kept, so the next look reads again.
- **Why 15 minutes.** The number is not new. It is the time for which Momentum itself trusts a finding before it starts a project again, and the detail view uses it. A second number in the list would bring back the disagreement that this change removes. A project that was started and then has no fresh finding stays “being tried again” in both views; the time matters only when no start has arrived.
- **Proof on the real page.** The cases run the real list, the real detail view and the real code for the rows over the same records. The page itself is not changed. Whether a real list agrees with its detail views can only be seen with the installed version.
- **The look after the installation.** It has an owner and a place: Claude Builder One makes it on the first day with this version and has entered it on the list of owed looks.

### Framework generality

The Chief of Staff follows projects and starts them again when they stand still. The console shows them in a list, and each one in a detail view. The list does not depend on which program runs a session.

# Side-Effects Review — Group: a long task reports in plain sentences and ends with a short message

**Version / slug:** `group-long-tasks-report-and-end-in-plain-words`

**Change class:** correction — corrects: observed: on 28 December 2026 the closing message of a long task carried a list of files that hid why the task had stopped, and in December 2026 the reports of unattended runs were a form with counts and ticks every 30 minutes, also at night, and the person could not tell from them what had changed — surface: the last message of a long task in the conversation, and the messages an unattended run sends to a person

1. **Harm, one per member:** (1) The closing message of a long task was long. The list of files made the reason for the stop hard to find, and the count could include work that did not belong to the task. Reported on 28 December 2026. (2) An unattended run was told to send a filled-in form every 30 minutes, day and night: a count of rounds, ticks, lists of tasks. The person got many messages and could still not tell what was different for them.
2. **Smallest change:** (1) The stop hook sends the ending once. The goal and the list of files stay in the record of the run for the same conversation, and the next session of that conversation gets them as private context. LIVE: on with the installation. (2) The reminder that exists comes every 90 minutes and asks for two or three plain sentences. The skill says when: by day for a run a person started, at most three times a day for one the agent started, and an interval the person names counts. LIVE: on with the installation; agents that have the skill get the same passages.
3. **Left out:** (1) The question whether work was put off is not part of this change. No new timer starts a session. (2) No new timer, setting or check. The run itself, its record and the message at a stop stay as they are.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A long task ends with why it stopped and what the person can do, without a list of files | group-long-tasks-report-and-end-in-plain-words.md | upgrades/side-effects/long-tasks-report-and-end-in-plain-words.eli16.md |
| The reports of a run on its own come less often and say what is different now | group-long-tasks-report-and-end-in-plain-words.md | upgrades/side-effects/long-tasks-report-and-end-in-plain-words.eli16.md |

The first part changes how a run ends, the second how it reports before that; the second is built on top of the first, and each keeps its own lines. The joined run tests both together, with all tests of the updater and every test that reads or runs the stop script. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one ends a long task with a short message, and one makes its reports plain and less frequent, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the ending of a long task a revert does. For the reports a revert does.

## Side-effects questions

1. **Over-block:** Three choices that are written like paths in one folder, with commas alone, can become a general request for a decision; the task stays blocked until the person answers. A person who liked a report every half hour names that interval, and it counts.
2. **Under-block:** If no session can receive the list of files, it can wait more than a day. The reminder comes when a run tries to end a turn, as before: a run that works for hours inside one turn is not reminded.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** None is added; the name of a file is context and gives no permission. None is added. See docs/signal-vs-authority.md.
5. **Interactions:** The first part changes how a run ends, the second how it reports before that; the second is built on top of the first, and each keeps its own lines. A run that a person stopped sends no letter about its files, and an undelivered letter leaves the work to the next session. In `.claude/skills/autonomous/hooks/autonomous-stop-hook.sh` this part changes three lines: a comment that names the ability, the interval of 5400 seconds in place of 1800, and the words of the reminder. They start and send nothing by themselves.
6. **External surfaces:** One shorter message at the end of a long task; Fewer and plainer messages from a run on its own.
7. **Multi-machine posture:** The computer that holds the record of the run sends its messages; nothing new crosses between computers. Each run reports from the computer it works on.
8. **Rollback cost:** revert the commit, or one member's files. The long ending comes back with the next update of the hook; records that exist stay readable. The old passages come back with the next update of the skill; a run that is going keeps its interval.

## Framework generality

The record of a run and the way of its messages are the same for every engine. The skill and its reminder are the same for every engine that runs it.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The ending of a long task, joined with main, on 28 December 2026: without the repair but with the new tests 87 of 99 cases of the five test files pass and exactly the twelve planned ones fail. With it all 2304 cases of 304 files pass, none skipped.
- The reports of a run on its own, joined with main, on 28 December 2026: the case on the interval fails without the change as planned; a second test file cannot load on the old code, so it proves nothing there and the texts were compared byte for byte instead. With the change all cases that ran in 331 files pass; three that need a speech program are skipped on main too.

## 6b. Operator-surface quality

No page changes for this part. No page changes for this part.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Nothing repeats; the ending is sent once. The reminder existed; it comes less often.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The record of a run existed; its files went to the person instead of the next session. The reminder and the skill existed; they asked for a form every half hour.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the ending of a long task; one run for the reports of a run on its own), every run completed; every point is answered in the member's record: One completed run for the ending of a long task on 28 December 2026 with three points, all are answered in its record, One completed run for the reports of a run on its own on 28 December 2026 with five points, all are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The last message of a long task is short

- **Harm:** On 28 December the reported problem was a long closing message. The file list made the reason for stopping hard to find. The count could include unrelated work.
- **Smallest change:** Let the stop hook send the ending once. Keep the goal and the list of files in the run record for the same conversation.
- **Left out on purpose:** A separate question about postponing work is outside this change. No new timer starts a session.

### Summary of the change

Let the stop hook send the ending once. Keep the goal and the list of files in the run record for the same conversation.

### Decision-point inventory

Only a judged success can say the task is finished. A file name is context and never grants permission to act. An explicit stop suppresses the review letter.

### 1. Over-block

If no session can receive the list, it can wait more than a day. Three comma-separated choices that resemble paths in one folder can produce a general request for a decision.

### 2. Under-block

Two short names without extensions can remain readable. The task label falls back to a neutral description when it resembles a path or instruction.

### 3. Level-of-abstraction fit

Simplest sound route: Let the stop hook send the ending once. Keep the goal and the list of files in the run record for the same conversation.

### Framework generality

The same run record and routing rules apply on every installation.

### 4. Signal and authority

Only a judged success can say the task is finished. A file name is context and never grants permission to act. An explicit stop suppresses the review letter. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The run record keeps its goal and hands it over as context. A new message alone does not restart the task.

### 6. External surfaces

People following long tasks in Telegram see a short ending. The private list stays with the conversation.

### 7. Multi-machine posture

The server that holds the run record uses its existing message router. No new synchronization or cross-machine delivery guarantee is introduced.

### 8. Rollback cost

Revert the change and refresh the shipped hook. Existing run records remain readable.

### Conclusion

Let the stop hook send the ending once. Keep the goal and the list of files in the run record for the same conversation. Read the elapsed time recorded at handoff and check for unread lists older than a day. The review is scheduled for 6 January.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. One review per ended run uses the existing delivery path. No additional retry loop is introduced. A failed injection leaves the context available.

### Evidence pointers

tests/e2e/scope-accretion-lifecycle.test.ts, tests/integration/scope-accretion-routes.test.ts, tests/unit/PostUpdateMigrator-autonomousHookPath.test.ts, tests/unit/autonomous-stop-hook-notify.test.ts, tests/unit/autonomous-stop-hook-scope-accretion.test.ts. Read the elapsed time recorded at handoff and check for unread lists older than a day. The review is scheduled for 6 January.

### Seen before

- **Searched:** .claude/skills/autonomous/hooks/autonomous-stop-hook.sh, src/commands/server.ts, src/core/AutonomousRunStore.ts, src/core/AutonomousSessions.ts, src/core/PostUpdateMigrator.ts, src/core/SessionManager.ts, src/messaging/userNotices.ts, src/server/routes.ts
- **Who calls it:** The stop hook and the server sweep handle ended runs.
- **Reused:** The run record, existing router and session bootstrap.
- **Not used:** A new timer or coordinator.

### Constitution check

One completed run on 28 December 2026 checked 113 standards. It reported three possible violations. The review found one remaining display limitation.

- The existing judge identifies the decision the person needs to make. The display filter changes only the wording. It cannot approve anything or decide whether work is complete. The original request remains available in the conversation.
- Three entries from one folder are the shortest list this rule shortens. It preserves two alternatives, addresses and choices joined by “or”. Three choices written like paths with commas alone may still produce a request for clarification. The reviewer reproduced this limit. The task stays blocked until the person answers.
- The report came from a private conversation on 28 December. The internal review records its source. The description of what the list obscured is our assessment of the old message.

### Second-pass review

**Reviewer:** Claude Builder Three
**Verdict:** PASS on the code.

The reviewer compared the final hook and its test with the previous version and tried the filter on invented questions. The review covered explicit stops, actual delivery and failed injection. Project Alignment and Jobs also accepted the wording. If no session can receive the list, it can wait more than a day. Three comma-separated choices that resemble paths in one folder can produce a general request for a decision.
Claude Builder Three compared both pairs. The sole difference is the invented topic number in tests/e2e/scope-accretion-lifecycle.test.ts. That file runs again on both heads. All other tests and the type check carry over unchanged.

Tier 1. Runtime file: .claude/skills/autonomous/hooks/autonomous-stop-hook.sh, src/commands/server.ts, src/core/AutonomousRunStore.ts, src/core/AutonomousSessions.ts, src/core/PostUpdateMigrator.ts, src/core/SessionManager.ts, src/messaging/userNotices.ts, src/server/routes.ts. Test file: tests/e2e/scope-accretion-lifecycle.test.ts, tests/integration/scope-accretion-routes.test.ts, tests/unit/PostUpdateMigrator-autonomousHookPath.test.ts, tests/unit/autonomous-stop-hook-notify.test.ts, tests/unit/autonomous-stop-hook-scope-accretion.test.ts.

- **Harm removed.** On 28 December the reported problem was a long closing message. The file list made the reason for stopping hard to find. The count could include unrelated work.
- **Smallest change.** Let the stop hook send the ending once. Keep the goal and the list of files in the run record for the same conversation.
- **Left out on purpose.** A separate question about postponing work is outside this change. No new timer starts a session.
- **Over-block and under-block.** If no session can receive the list, it can wait more than a day. Three comma-separated choices that resemble paths in one folder can produce a general request for a decision.
- **Failure.** An undelivered letter leaves the work available for a later session. A missing record during backoff can mean cancellation and stays silent.
- **Does the server wait?** If no session can receive the list, it can wait more than a day. Three comma-separated choices that resemble paths in one folder can produce a general request for a decision.
- **Layer and authority.** Only a judged success can say the task is finished. A file name is context and never grants permission to act. An explicit stop suppresses the review letter. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The server that holds the run record uses its existing message router. No new synchronization or cross-machine delivery guarantee is introduced.
- **External surfaces.** People following long tasks in Telegram see a short ending. The private list stays with the conversation.
- **Rollback.** Revert the change and refresh the shipped hook. Existing run records remain readable.
- LIVE: on with the installation

### Seen before

- **Searched:** .claude/skills/autonomous/hooks/autonomous-stop-hook.sh, src/commands/server.ts, src/core/AutonomousRunStore.ts, src/core/AutonomousSessions.ts, src/core/PostUpdateMigrator.ts, src/core/SessionManager.ts, src/messaging/userNotices.ts, src/server/routes.ts
- **Who calls it:** The stop hook and the server sweep handle ended runs.
- **Reused:** The run record, existing router and session bootstrap.
- **Not used:** A new timer or coordinator.

### Constitution check

One completed run on 28 December 2026 checked 113 standards. It reported three possible violations. The review found one remaining display limitation.

- The existing judge identifies the decision the person needs to make. The display filter changes only the wording. It cannot approve anything or decide whether work is complete. The original request remains available in the conversation.
- Three entries from one folder are the shortest list this rule shortens. It preserves two alternatives, addresses and choices joined by “or”. Three choices written like paths with commas alone may still produce a request for clarification. The reviewer reproduced this limit. The task stays blocked until the person answers.
- The report came from a private conversation on 28 December. The internal review records its source. The description of what the list obscured is our assessment of the old message.

### Framework generality

The same run record and routing rules apply on every installation.

## Member: A run on its own reports in plain sentences

- **Harm:** An unattended run was told to send a filled-in form every 30 minutes, day and night: a count of rounds, ticks, lists of tasks. The person got many messages and could still not tell what was different for them.
- **Smallest change:** The reminder that exists comes every 90 minutes and asks for two or three plain sentences. The skill says when: by day for a run a person started, at most three times a day for one the agent started, and an interval the person names counts. Agents that have the skill get the same passages.
- **Left out on purpose:** No new timer, setting or check. The run itself, its record on disk and the message at a stop stay as they are. The reminder comes when a run tries to end a turn, as before, so a run that works for hours inside one turn is not reminded.

### Summary of the change

The section on progress reports in the skill is written anew. The script that starts a run and the reminder in the stop hook say the same in short, and the default interval is 90 minutes. A small file holds the old and the new passages; the update uses it through the step for wording that exists.

### Decision-point inventory

None is added. The reminder that exists compares the time since the last report with the interval; only the default number changes.

### 1. Over-block

A person who liked a report every half hour hears less often until they say so. Naming an interval brings it back for that run, also at night.

### 2. Under-block

The reminder comes only when a run tries to end a turn. A run that works or waits for hours inside one turn is not reminded; the three hours are then an instruction, not a guarantee.

### 3. Level-of-abstraction fit

Simplest sound route: other words and another number in the reminder that exists, no second one beside it.

### Framework generality

The skill stands in three places, one for each kind of engine, and all get the same passages. The stop hook serves the engines that have one.

### 4. Signal and authority

Words and a reminder: a signal to the agent, with no authority over a message or over the run. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None in the code.

### 5. Interactions

If a file of the agent cannot be read or written, the update reports it and goes on, as today. The general sentence of at most three updates a day names its exception, what the person asked for; the skill says that its times count in a run a person started.

### 6. External surfaces

No route and no setting. What changes is the skill, the script that starts a run and the reminder at the end of a turn.

### 6b. Operator-surface quality

Nothing new to see or press.

### 7. Multi-machine posture

Each machine gets the skill with its own update. A run that goes on keeps the interval in its own state file, also when it moves to another machine.

### 8. Rollback cost

Revert the commit. LIVE: on with the installation; a run that is going keeps its interval.

### Conclusion

The reports come less often, and each says what is different now and what comes next. The case for the reminder runs the real stop hook: nothing is due after 80 minutes, a report is due after 90, and an interval the person named counts instead. The case for the update installs the shipped skill in all three places with a line of its own added: the passages change once, the line stays, and a second update changes nothing. A hook is replaced only if its bytes are the shipped ones.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added; the reminder that exists comes less often.

### Evidence pointers

tests/unit/autonomous-stop-hook-topic-keyed.test.ts, tests/unit/PostUpdateMigrator-autonomousStopHook.test.ts. The case for the reminder runs the real stop hook: nothing is due after 80 minutes, a report is due after 90, and an interval the person named counts instead. The case for the update installs the shipped skill in all three places with a line of its own added: the passages change once, the line stays, and a second update changes nothing. A hook is replaced only if its bytes are the shipped ones.

### Seen before

- **Searched:** our records, the pull requests and the skill.
- **Found:** the interval could be named already. Nothing said what a report should contain, except the form.
- **Changed:** the form, the default and when a report is due.

### Constitution check

One run, five points.

- **The interval.** The rule book names one hour as the default and lets the charter of a role set another interval; for unattended runs this skill sets 90 minutes on purpose.
- **At most three times a day in a run the agent started.** That counts reports on progress. The result, a blocker only the person can lift, and the reason for a stop go at once and are not counted.
- **By day only.** At night whatever is urgent still goes, and so does everything if the person named an interval, asked for night reports or wrote in the last two hours.
- **A report without a result.** A run a person started is work they are waiting for, so one sentence on what it waits for and until when is progress on that. It is not sent for work nobody asked for more than three times a day.
- **No proof through a real message channel.** The conclusion now says only what the reports contain. The way a message is sent does not change, and the case for the reminder runs the real stop hook.

### Second-pass review

**Reviewer:** Claude Builder Four

**Concur: PASS.** Code read by a non-author on 28 December 2026; the meaning was read by Project Alignment and the words by Constitutional Alignment, both PASS.

- The hash of the replaced stop hook is that of the shipped file, computed again by the reader.
- Read a second time by Codex Builder One, only for the join with the change on the last message of a run: the update knows both shipped forms of the hook, both end in the same joint file, a second update changes nothing, and a hook somebody changed is left alone.
- Skill and script change only by whole shipped passages, so an added line stays; a second update finds nothing to do.
- A person who names an interval for a run at night would have heard nothing. All three places now name that case.
- No test and no type check was run by the reader; the rows decide that.

Tier 1. Runtime files: .claude/skills/autonomous/SKILL.md, .claude/skills/autonomous/hooks/autonomous-stop-hook.sh, .claude/skills/autonomous/scripts/setup-autonomous.sh, src/core/autonomousReportText.ts, src/core/PostUpdateMigrator.ts. Test files: tests/unit/autonomous-stop-hook-topic-keyed.test.ts, tests/unit/PostUpdateMigrator-autonomousStopHook.test.ts.

- **Harm removed.** An unattended run was told to send a filled-in form every 30 minutes, day and night: a count of rounds, ticks, lists of tasks. The person got many messages and could still not tell what was different for them.
- **Smallest change.** The reminder that exists comes every 90 minutes and asks for two or three plain sentences. The skill says when: by day for a run a person started, at most three times a day for one the agent started, and an interval the person names counts. Agents that have the skill get the same passages.
- **Left out on purpose.** No new timer, setting or check. The run itself, its record on disk and the message at a stop stay as they are. The reminder comes when a run tries to end a turn, as before, so a run that works for hours inside one turn is not reminded.
- **Over-block.** A person who liked a report every half hour hears less often until they say so. Naming an interval brings it back for that run, also at night.
- **Under-block.** The reminder comes only when a run tries to end a turn. A run that works or waits for hours inside one turn is not reminded; the three hours are then an instruction, not a guarantee.
- **Failure.** If a file of the agent cannot be read or written, the update reports it and goes on, as today.
- **Does the server wait?** No. The words are written by the update.
- **Layer and authority.** Words and a reminder: a signal to the agent, with no authority over a message or over the run. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine gets the skill with its own update. A run that goes on keeps the interval in its own state file, also when it moves to another machine.
- **External surfaces.** No route and no setting. What changes is the skill, the script that starts a run and the reminder at the end of a turn.
- **Rollback.** Revert the commit. Runs started afterwards get the old default again; the passages in an installed skill stay until an update replaces them, and do no harm.

### Seen before

- **Searched:** our records, the pull requests and the skill.
- **Found:** the interval could be named already. Nothing said what a report should contain, except the form.
- **Changed:** the form, the default and when a report is due.

### Constitution check

One run, five points.

- **The interval.** The rule book names one hour as the default and lets the charter of a role set another interval; for unattended runs this skill sets 90 minutes on purpose.
- **At most three times a day in a run the agent started.** That counts reports on progress. The result, a blocker only the person can lift, and the reason for a stop go at once and are not counted.
- **By day only.** At night whatever is urgent still goes, and so does everything if the person named an interval, asked for night reports or wrote in the last two hours.
- **A report without a result.** A run a person started is work they are waiting for, so one sentence on what it waits for and until when is progress on that. It is not sent for work nobody asked for more than three times a day.
- **No proof through a real message channel.** The conclusion now says only what the reports contain. The way a message is sent does not change, and the case for the reminder runs the real stop hook.

### Framework generality

The skill stands in three places, one for each kind of engine, and all get the same passages. The stop hook serves the engines that have one.

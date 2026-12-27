# Side-Effects Review — Group: finished feedback work is not repaired twice, and a second hang of a session is reported

**Version / slug:** `group-finished-work-and-second-hang`

**Change class:** correction — corrects: observed: on 26 December 2026 work items that were finished and closed still stood in the queue of the feedback fixer, so it could have repaired them a second time; after one notice about a quiet session, the watcher kept that session marked as reported for good, so a later and separate hang of the same session was never reported — surface: the feedback queue, its count on the dashboard and the choice of the next repair and the silence watcher, ActiveWorkSilenceSentinel

1. **Harm, one per member:** (1) A report that needs a repair gets a work item. When that work item was finished and closed, its row stayed in the queue of the feedback fixer. A fixer that may start would have done finished work again. Seen in the live queue on 26 December 2026. (2) The silence watcher tells the conversation when a session has shown nothing new for a long time. After that one notice it did not look at the session again until the server started anew. If the session worked on and then hung a second time, nobody was told.
2. **Smallest change:** (1) The queue leaves out a row whose work item is completed, archived or abandoned, as long as no new report has come since the closing. The fixer notes a closing, with its time, in the check it already makes. (2) One condition: when a session has printed something since it was reported, its next silence is a new one and is judged like the first.
3. **Left out:** (1) The reports, the rows, the sorting of open work, the ranking, the daily limit and who may start a repair. (2) The time limits, the nudge before a notice, the wording and the place of the notice. After an automatic restart that failed, nobody is told of a later hang, as before; automatic restarts are off by default.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Finished feedback work is no longer offered to the feedback fixer | group-finished-work-and-second-hang.md | upgrades/side-effects/finished-work-and-second-hang.eli16.md |
| A second hang of the same session is reported | group-finished-work-and-second-hang.md | upgrades/side-effects/finished-work-and-second-hang.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen in use or in the code, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** Finished feedback work is no longer offered; work that may still be open always is. A resting session whose status line alone moves may be called quiet a second time; this is counted for seven days after the installation.
2. **Under-block:** If a work item is closed, reported again and changed again before the next check, that report is not seen as new; the next report brings the item back. The silence watcher sees output and time, not meaning.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member may change or delete anything it could not change or delete before. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The sorting that is repeated after 30 days leaves finished feedback work out. An older version reads the note of a closing as before. A session that worked on and then rests gets no second notice, by the rule that is already there.
6. **External surfaces:** the feedback queue and its count get smaller on the dashboard and in the two answers of the server; the summary has one new number, closedWork; the same notice about a quiet session as before, in the same conversation; it can come again for a new hang.
7. **Multi-machine posture:** as in the members' records: the machine that owns the feedback queue notes the closing; each machine watches its own sessions. Nothing new is sent between machines.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The feedback queue is read from the own lists of the agent, never by a model. The silence watcher compares the time of the last output, the same for claude-code, codex-cli and gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The feedback queue: without the change exactly twelve of 213 cases fail. With it, joined with the main branch of 26 December, 1105 unit, 40 integration and 26 end-to-end cases pass, none skipped.
- The silence watcher: without the change exactly two of 18 cases fail. With it, joined with the main branch of 26 December, 98 unit, 13 integration and 3 end-to-end cases pass, none skipped.

## 6b. Operator-surface quality

No new text or button.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change to the layout of a page; the feedback list on the dashboard only holds fewer rows.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The feedback fixer notes a closing once, in the check it already makes. A second notice about a quiet session needs new output and then a whole quiet stretch, half an hour by default.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the feedback queue, three points, all answered in the record, one run for the silence watcher, six points, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Finished feedback work leaves the queue

- **Harm:** a report that needs a repair gets a work item. When that work item was finished and closed, its row stayed in the queue of the feedback fixer. A fixer that may start would have done finished work again. Seen in the live queue on 26 December 2026.
- **Smallest change:** the queue leaves out a row whose work item is completed, archived or abandoned, as long as no new report has come since the closing. The fixer notes a closing in its ordinary check, with the time, the way the sorting already did. The sorting that is repeated after 30 days leaves finished work out.
- **Left out on purpose:** the reports, the rows, the sorting of open work, the ranking, the daily limit and who may start a repair. Nothing is deleted, sorted again or sent to a model.

### Summary of the change

openWork in FeedbackTriageService.ts decides which rows are open; queue and summary both use it. noteClosing is the writing of a closing, taken out of the sorting; the check of the fixer in FeedbackExecutorService.ts calls it for sorted work only.

### Decision-point inventory

One: is this work finished? It follows from the state of the work item and the times of the reports.

### 1. Over-block

If a closed item is reported again and then changed again, all before the next check, that report does not bring it back. The next report does.

### 2. Under-block

An item that is reopened by hand and closed again keeps its first noted time, so it can stay in the queue although it is done.

### 3. Level-of-abstraction fit

Simplest sound route: the one list that the pages, the count and the fixer already share.

### Framework generality

The same for every engine: the queue is read from the agent’s own lists, never by a model.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The rule for a repair that failed again after its release is unchanged: the sorting puts it back to work, its work item becomes active, and it is offered again.

### 6. External surfaces

The queue and its count get smaller on the dashboard and in the two answers of the server. The summary has one new number, closedWork: how many finished rows were left out.

### 7. Multi-machine posture

The machine that owns the feedback queue notes the closing, under the same lock as every other write there. Nothing is sent between machines.

### 8. Rollback cost

Revert the commit. The rows were never changed, only the note of the closing, which now also holds its time; older code reads such a note as before.

### Conclusion

Finished feedback work leaves the queue once its closing is noted, and a report received after that brings it back. Two edges stay: a report is not seen as new when the closed item is changed again after it and before the next check, and an item closed a second time can stay in the queue. What cannot be read stays visible. After the installation the queue is read once after the next check of the fixer: finished work items are gone from it, and the count says the same number. Nothing is switched for it.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or further try is added.

### Evidence pointers

tests/unit/feedback-factory/triage-service.test.ts, tests/unit/feedback-factory/execute-service.test.ts, tests/e2e/feedback-triage-lifecycle.test.ts. After the installation the queue is read once after the next check of the fixer: finished work items are gone from it, and the count says the same number. Nothing is switched for it.

### Seen before

- **Searched:** every reader of the queue and of its count, the places that write a closing down, how a fault comes back after its repair, open pull requests and waiting changes.
- **Found:** a report that comes after the closing starts no new work item. Hiding every closed item would have hidden such a report, so the item then stays in the queue.
- **Found:** the closing was noted only by the sorting. Where the sorting is off, nobody noted it. The fixer now does it too, with the same function. As long as neither of them runs, only the number of reports can tell, and an item with new reports stays.
- **Found by a second reader:** a report between the closing and its note could disappear once the work item was changed again. The note now holds the time of the closing itself, and nothing moves it later.
- **Found by a second reader:** when a fault came back and reopening its work item failed, it would have left the queue. Work that was sorted again after a closing now stays.
- **Found by the test run:** after 30 days in the queue an item is sorted again. That also took finished items and would have opened their work items again. Finished work is now left out there too.
- **Limit:** the work item keeps no time of its closing, only of its last change. If it is closed, reported again and changed again before the next check, that report is not seen as new.
- **Differs:** nothing found.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named 3 points; all are answered here.

- **Verify the State, Not Its Symbol:** the closing itself has no time of its own in the work item. Both times used are written by the server at or after the closing, and the earlier one is nearer to it. After a second closing the older note counts; that shows an item once too often and never hides one. Both edges are named above and in the conclusion.
- **Judgment Within Floors:** true for a report that arrives between the closing and the note. The fixer now notes a closing in each check, so that time is at most the time until the next check. Keeping every such item would keep items whose reports are all older than the closing, which is the harm this change removes. The report itself is kept and counted, and the next one brings the item back.
- **Bug-Fix Evidence Bar:** right. The conclusion said more than the record proves. It now names both edges, and the text for users says from when a new report counts.

### Second-pass review

**Reviewer:** echo-ladder-operations, not the author
**Verdict:** PASS on the code

- Read on 26 December 2026, on head 6161bc76, the whole difference, the whole check of the fixer and the lock of the store. A time that cannot be read leaves the item in the queue.
- Queue and count come from one function, and a failed read leaves every row counted.
- The fixer notes a closing under the same owner lock as its other writes, after its stop paths. A machine that no longer owns the queue is refused.
- Asked for: a repair that failed again after its release must come back by itself. It is in, as a case.
- Confirmed on the final head f0011447 on the same day: only a test case of the change before this one was corrected. The code of this change is identical.
- Confirmed on the same day on head 5c614a95, which stands alone, without the neighbouring repair: the lines of code and tests are the same, and joined with that repair it gives exactly the tree that was tested before.
- Confirmed on the same day on the final head c132b874, after a second reading by another session: the time of the closing stands in the note itself, and a closing counts only when nothing was sorted after it. Every doubt shows more work, never less.
- This is a pass on the source. Starting repairs again is a separate step and not part of it.

Tier 1. Runtime file: src/feedback-factory/triage/FeedbackTriageService.ts and src/feedback-factory/execute/FeedbackExecutorService.ts. Test file: tests/unit/feedback-factory/triage-service.test.ts, tests/unit/feedback-factory/execute-service.test.ts, tests/e2e/feedback-triage-lifecycle.test.ts.

- **Harm removed.** A report that needs a repair gets a work item. When that work item was finished and closed, its row stayed in the queue of the feedback fixer. A fixer that may start would have done finished work again. Seen in the live queue on 26 December 2026.
- **Smallest change.** The queue leaves out a row whose work item is completed, archived or abandoned, as long as no new report has come since the closing. The fixer notes a closing in its ordinary check, with the time, the way the sorting already did. The sorting that is repeated after 30 days leaves finished work out.
- **Left out on purpose.** The reports, the rows, the sorting of open work, the ranking, the daily limit and who may start a repair. Nothing is deleted, sorted again or sent to a model.
- **Over-block and under-block.** Over-block and under-block: finished work is no longer offered; work that may still be open always is.
- **Failure.** If the work item, the number of reports, a report or a time cannot be read, the row stays in the queue. If the lists cannot be read for the count, every row is counted.
- **Does the server wait?** No wait is added. The feedback fixer notes a closing in the check it already makes.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that owns the feedback queue notes the closing, under the same lock as every other write there. Nothing is sent between machines.
- **External surfaces.** The queue and its count get smaller on the dashboard and in the two answers of the server. The summary has one new number, closedWork: how many finished rows were left out.
- **Rollback.** Revert the commit. The rows were never changed, only the note of the closing, which now also holds its time; older code reads such a note as before.

### Seen before

- **Searched:** every reader of the queue and of its count, the places that write a closing down, how a fault comes back after its repair, open pull requests and waiting changes.
- **Found:** a report that comes after the closing starts no new work item. Hiding every closed item would have hidden such a report, so the item then stays in the queue.
- **Found:** the closing was noted only by the sorting. Where the sorting is off, nobody noted it. The fixer now does it too, with the same function. As long as neither of them runs, only the number of reports can tell, and an item with new reports stays.
- **Found by a second reader:** a report between the closing and its note could disappear once the work item was changed again. The note now holds the time of the closing itself, and nothing moves it later.
- **Found by a second reader:** when a fault came back and reopening its work item failed, it would have left the queue. Work that was sorted again after a closing now stays.
- **Found by the test run:** after 30 days in the queue an item is sorted again. That also took finished items and would have opened their work items again. Finished work is now left out there too.
- **Limit:** the work item keeps no time of its closing, only of its last change. If it is closed, reported again and changed again before the next check, that report is not seen as new.
- **Differs:** nothing found.

### Constitution check

The check was completed on this record on 26 December 2026, against 113 standards. The run named 3 points; all are answered here.

- **Verify the State, Not Its Symbol:** the closing itself has no time of its own in the work item. Both times used are written by the server at or after the closing, and the earlier one is nearer to it. After a second closing the older note counts; that shows an item once too often and never hides one. Both edges are named above and in the conclusion.
- **Judgment Within Floors:** true for a report that arrives between the closing and the note. The fixer now notes a closing in each check, so that time is at most the time until the next check. Keeping every such item would keep items whose reports are all older than the closing, which is the harm this change removes. The report itself is kept and counted, and the next one brings the item back.
- **Bug-Fix Evidence Bar:** right. The conclusion said more than the record proves. It now names both edges, and the text for users says from when a new report counts.

### Framework generality

The same for every engine: the queue is read from the agent’s own lists, never by a model.

## Member: A session that hangs a second time is reported again

- **Harm:** the watcher tells the conversation when a session has shown nothing new for a long time. After that one notice it did not look at the session again until the server started anew. If the session worked on and then hung a second time, nobody was told.
- **Smallest change:** one condition: when a session has printed something since it was reported, its next silence is a new one and is judged like the first.
- **Left out on purpose:** the time limits, the nudge before a notice, the wording and the place of the notice, and the rule that a resting session is not called stuck. A known gap also stays, on purpose: after an automatic restart that failed, nobody is told of a later hang, because watching again there could cause another restart. Automatic restarts are off by default.

### Summary of the change

The rule for a new silence now covers sessions that were reported, not only resting ones. Tier 1.

### Decision-point inventory

One: whether a silence is the one already reported or a new one.

### 1. Over-block

None: nothing is blocked. A false second notice is the risk named above.

### 2. Under-block

After a failed automatic restart a later hang is still not told. Known and left on purpose.

### 3. Level-of-abstraction fit

Simplest sound route: the loop that decides whether a session is already being handled.

### Framework generality

The rule is the same for claude-code, codex-cli and gemini-cli: it compares the time of the last output, not what is on the screen.

### 4. Signal and authority

Signal only. The watcher blocks nothing and ends nothing here. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Needs the change that knows a resting session from a stuck one: without it a resting Codex session would be reported again and again.

### 6. External surfaces

The same notice as before, in the same conversation. It can now come again for a new hang.

### 7. Multi-machine posture

None. Each machine watches its own sessions.

### 8. Rollback cost

Revert the commit.

### Conclusion

A new hang is told, the same one is told once. Counted in the records of the watcher: sessions do go quiet a second time after a notice. That is an upper limit, not a count of missed hangs, because the records do not say how many of them were real.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None added: no new timer, no loop, no new stored state.

### Evidence pointers

tests/unit/monitoring/ActiveWorkSilenceSentinel-resting.test.ts. Counted in the records of the watcher: sessions do go quiet a second time after a notice. That is an upper limit, not a count of missed hangs, because the records do not say how many of them were real.

### Seen before

- **Searched:** the watcher, its tests, what has landed on this file, open changes, and the other watchers that send a notice.
- **Found:** the change before this one already watches again after a rest; this one uses the same condition after a notice.
- **Differs:** nothing prior differs.

### Constitution check

One completed run, 113 standards, six possible points, all answered here; the code stays.

- **Can the same hang be told twice?** Only if the session printed something in between and then was silent again for the whole time limit. The watcher sees output and time, not meaning. A stray line in a hang can therefore lead to a second notice. How often that happens is counted for seven days after the installation; if more than one in five second notices is false, the rule for what a hang is gets repaired.
- **Can the notices go on without end?** Each one needs new output and then a whole quiet stretch, half an hour by default. The watcher adds no action of its own: nothing is started, ended or repeated by it.
- **Why is a later hang not told after a failed automatic restart?** Watching again there could cause another restart. That rule is older and is not touched. The automatic restart is off by default, so by default the gap does not occur.
- **Is that gap put off without an owner?** It is named in this record and stays on the builder's list together with the count of seven days, which will show whether it ever happens.
- **Is the fault shown?** Yes: with the code before the change a session that worked on and hung again gave no second notice, in two of three situations tried, and two new cases fail there. The numbers of quiet stretches are an upper limit and not a count of missed hangs; the record says so.
- **Who sees the notice?** The people who already read that conversation. The place, the words and the readers do not change.

### Second-pass review

**Reviewer:** Ladder Operations for the code and Project Alignment for the wish. Neither built the change.

**Verdict:** PASS on the code and YES on the wish, on 26 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The same hang cannot be told twice: its last output stays the same.
2. All three cases were read.
3. The gap after a failed automatic restart is named and stays.
4. Notices are to be counted for seven days after the installation.

Tier 1. Runtime file: src/monitoring/ActiveWorkSilenceSentinel.ts. Test file: tests/unit/monitoring/ActiveWorkSilenceSentinel-resting.test.ts.

- **Harm removed.** The watcher tells the conversation when a session has shown nothing new for a long time. After that one notice it did not look at the session again until the server started anew. If the session worked on and then hung a second time, nobody was told.
- **Smallest change.** One condition: when a session has printed something since it was reported, its next silence is a new one and is judged like the first.
- **Left out on purpose.** The time limits, the nudge before a notice, the wording and the place of the notice, and the rule that a resting session is not called stuck. A known gap also stays, on purpose: after an automatic restart that failed, nobody is told of a later hang, because watching again there could cause another restart. Automatic restarts are off by default.
- **Over-block and under-block.** A Claude session that rests while only its status line moves may be called quiet a second time. This is to be counted for seven days after the installation. If more than one notice in five is false, the rule for what a hang is gets repaired; no limit on notices is added.
- **Failure.** None added. It is one comparison of two times that are already there.
- **Does the server wait?** No. A hang that nobody hears of can last for hours.
- **Layer and authority.** Signal only. The watcher blocks nothing and ends nothing here. See docs/signal-vs-authority.md.
- **Multi-machine posture.** None. Each machine watches its own sessions.
- **External surfaces.** The same notice as before, in the same conversation. It can now come again for a new hang.
- **Rollback.** Revert the commit.

### Seen before

- **Searched:** the watcher, its tests, what has landed on this file, open changes, and the other watchers that send a notice.
- **Found:** the change before this one already watches again after a rest; this one uses the same condition after a notice.
- **Differs:** nothing prior differs.

### Constitution check

One completed run, 113 standards, six possible points, all answered here; the code stays.

- **Can the same hang be told twice?** Only if the session printed something in between and then was silent again for the whole time limit. The watcher sees output and time, not meaning. A stray line in a hang can therefore lead to a second notice. How often that happens is counted for seven days after the installation; if more than one in five second notices is false, the rule for what a hang is gets repaired.
- **Can the notices go on without end?** Each one needs new output and then a whole quiet stretch, half an hour by default. The watcher adds no action of its own: nothing is started, ended or repeated by it.
- **Why is a later hang not told after a failed automatic restart?** Watching again there could cause another restart. That rule is older and is not touched. The automatic restart is off by default, so by default the gap does not occur.
- **Is that gap put off without an owner?** It is named in this record and stays on the builder's list together with the count of seven days, which will show whether it ever happens.
- **Is the fault shown?** Yes: with the code before the change a session that worked on and hung again gave no second notice, in two of three situations tried, and two new cases fail there. The numbers of quiet stretches are an upper limit and not a count of missed hangs; the record says so.
- **Who sees the notice?** The people who already read that conversation. The place, the words and the readers do not change.

### Framework generality

The rule is the same for claude-code, codex-cli and gemini-cli: it compares the time of the last output, not what is on the screen.

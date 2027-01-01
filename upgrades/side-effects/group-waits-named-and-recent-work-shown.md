# Side-Effects Review — Group: Work names waits as waits and shows recent work on every project

**Version / slug:** `group-waits-named-and-recent-work-shown`

**Change class:** correction — corrects: observed: A project could appear to be moving while all its steps were on hold or only a measurement was due.; Recent work was missing on a project when the person had not written in its conversation. The description of a smaller task could also stand in the place of the description of the project. — surface: the project summary that agents read, and the line of a project on the Work page and the rows of projects on the Work page

1. **Harm, one per member:** (1) Whoever read the list took a wait for progress, and a project on hold could stand above active work. (2) A project could look quiet while work was under way, and its row could speak of a part instead of the whole.
2. **Smallest change:** (1) The Work page and the summary use the same words for a wait. Work stands ahead of these waits, and each row says whether it counts as moving. (2) A current goal that comes from results of tools counts also without a message of the person. When the project list supplies the words, an active parent goes before its part in the same conversation.
3. **Left out:** (1) The stored verdict, the permission to restart and the time of the next check stay as they are. If a wait for a decision of the person and a dated wait of the agents are recorded at once, the dated one is shown, as before. (2) Who may see a note, how old it may be and how long it may be stays as it is. A message that only arrived is still no work, and a note does not prove that work is finished.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The project summary says when work is waiting | group-waits-named-and-recent-work-shown.md | upgrades/side-effects/waits-named-and-recent-work-shown.eli16.md |
| Work shows recent activity and keeps the purpose of the project | group-waits-named-and-recent-work-shown.md | upgrades/side-effects/waits-named-and-recent-work-shown.eli16.md |

The second member stands on the first, and both change `src/server/workProjectsRoutes.ts` one after the other. The first takes the words for a wait from a shared file and sorts the rows. The second chooses which recent work and which description a row may show. Neither changes the lines of the other. The joined run tests both on one tree. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both make the line of a project say what is really going on, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** The two members meet only in `src/server/workProjectsRoutes.ts`. One decides the words and the order of a row, the other its note and its description.
- **Which setting removes it?** For the words of a wait no setting is added. For recent work on a row no setting is added.

## Side-effects questions

1. **Over-block:** No action is blocked by the new words. A goal without any result of a tool is left out, as before.
2. **Under-block:** A reader that uses only the stored verdict can still count a wait as movement. Two computers can show different notes for one project, because each reads the summaries it has.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No new right. The check who may see a conversation is unchanged. See docs/signal-vs-authority.md.
5. **Interactions:** The two members meet only in `src/server/workProjectsRoutes.ts`. One decides the words and the order of a row, the other its note and its description. A wait for a decision of the person stays outside the group that waits for agents, and it does not sink in the list. The note goes after three hours. “Moving” has its own, longer limit, so a project can read as moving without a note.
6. **External surfaces:** A project that only waits for a measurement reads “Agents are measuring it”, with the day of the report if one is set; The note on recent work can appear on a project in whose conversation the person never wrote. No wording is new.
7. **Multi-machine posture:** Each server makes the words from the records it can read, in the time zone that is set there. Each server reads the summaries that lie on it.
8. **Rollback cost:** revert the commit, or one member's files. For the words of a wait: revert. Nothing stored has to be repaired. For recent work on a row: revert. Nothing stored has to be repaired.

## Framework generality

The server prepares the same words whichever program runs the project. The note comes from the summary of a conversation, whichever program works there.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the repair exactly seven of the 184 cases in its four test files fail. With it all 28531 cases of the 826 named files pass.
- Without the repair exactly four of the 75 cases in its three test files fail. With it all 20436 cases of the 184 named files pass. Thirteen more files run in the joined run before the landing.

## 6b. Operator-surface quality

One line of a project can read differently on Work, and waiting projects stand lower. More rows can carry the known note.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The words are made when a list is read. No work is started by them. The note is read with the list. Nothing repeats.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - The project summary says when work is waiting: Earlier landed changes: none near. Words searched: labels, moving, prepares, dated, ahead, project, measurement, put.
  - Work shows recent activity and keeps the purpose of the project: 2026-12-29 #5636 "A quiet project says where its work goes on"; 2026-12-31 #5748 "A quiet run can see its recent goal in a reminder".
- **Differs:** Work already had words for held steps and dated waits. The summary now shares them, and both know a pending measurement. The note and the choice of a description existed. The old limit to conversations with a message of the person is gone.

## Constitution check

Checked for each change by 1 January 2027 (one check for the words of a wait; one check for recent work on a row), every run completed; every point is answered in the member's record: One completed check for the words of a wait with one possible point, answered in the record, One completed check for recent work on a row with three possible points, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The project summary says when work is waiting

- **Harm:** A project could appear to be moving while all its steps were on hold or only a measurement was due.
- **Smallest change:** Use the same wait labels on the Work page and in the project summary. Put work ahead of these waits and mark which rows count as moving.
- **Left out on purpose:** The verdict and every restart stay as they are. Only the words, the order and which rows count as moving change.

### Summary of the change

The summary adds a status label, an activity category for counting and a separate note about progress. The Work page shares the wait labels and sorts waits after other projects in the same state.

### Decision-point inventory

A recorded wait takes precedence over a measurement. A wait for your decision stays outside the group waiting on work.

### 1. Over-block

No action is blocked by the new labels.

### 2. Under-block

Readers using only the stored verdict can still count waits as movement. If a wait for a decision of the person and a dated wait of the agents are recorded at once, the dated wait is shown, as before this change. No case covers that.

### 3. Level-of-abstraction fit

Simplest sound route: The server already has the checks, deadlines and wait reasons when it prepares the rows.

### Framework generality

The server prepares the same labels regardless of the framework running the project.

### 4. Signal and authority

The display does not decide whether to restart work or ask a question. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No new judgment is requested. The summary reads existing decisions.

### 5. Interactions

The next check time and permission to restart remain independent of the displayed words.

### 6. External surfaces

The project summary adds stateWords, activity and progressWords. The Work page keeps its existing state field. Both lists put moving work before waits. Beyond that their orders are their own.

### 7. Multi-machine posture

The summary formats dates in the configured time zone and falls back to local time.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A reader can tell why work is waiting without treating a wait as evidence of progress. Without the change, Work labels a lone measurement as moving and can put a held project ahead of active work. Checks and inspections lack the summary labels for report deadlines and dated waits. The summary can put a held inspection ahead of verified progress. The dashboard response lacks the wait label when timing is unknown, and a failed read lacks its own progress explanation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Preparing the summary starts no work and schedules no repeat.

### Evidence pointers

tests/e2e/chief-of-staff-alive.test.ts, tests/unit/ChiefOfStaffLoop.test.ts, tests/unit/cos-measured-loop.test.ts and tests/unit/work-projects-quiet-stalled.test.ts. Without the change, Work labels a lone measurement as moving and can put a held project ahead of active work. Checks and inspections lack the summary labels for report deadlines and dated waits. The summary can put a held inspection ahead of verified progress. The dashboard response lacks the wait label when timing is unknown, and a failed read lacks its own progress explanation.

### Seen before

- **Searched:** The Work route and the project summary both read project checks.
- **Found:** Work already described held steps and dated waits.
- **Difference:** The summary now shares those words and both views recognize pending measurements.

### Constitution check

One completed run on 1 January 2027 at 09:33 Pacific, 113 standards, one possible point, answered.

- **Can a dated wait of the agents hide a decision the person still owes (Verify the State, Not Its Symbol)?** Only the short status line names one of the two waits, and it names the same one as before this change. The sign that a project needs the person is taken from the recorded wait itself and not from that line. So the row stays marked as needing them, and its place and its question stay as they are. This change only brings the same line to the summary that agents read.

### Second-pass review

**Reviewer:** Project Momentum read the code, Jobs and Projects read whether it does what was ordered, both by 1 January 2027. Neither wrote any of the code or the cases, and neither ran the tests. Jobs and Projects gave the order and finished this record.

**Verdict:** PASS

1. The saved verdict, the permission to restart and the time of the next check are passed on as they were. Only three fields for display are new in the summary.
2. The words for each state moved into one file that the page and the summary share. They are unchanged, except that a project with nothing left but a measurement now says so.
3. A wait for a decision of the person is never counted as waiting on the agents and does not sink in the list.
4. An open automatic check beside a measurement keeps the project at “Moving”.
5. If a wait for the person and a dated wait of the agents are recorded at once, the dated wait is shown. That was so before this change, and no case covers it.

Tier 1. Runtime file: src/commands/server.ts, src/core/ChiefOfStaffLoop.ts, src/core/projectStateWords.ts and src/server/workProjectsRoutes.ts. Test file: tests/e2e/chief-of-staff-alive.test.ts, tests/unit/ChiefOfStaffLoop.test.ts, tests/unit/cos-measured-loop.test.ts and tests/unit/work-projects-quiet-stalled.test.ts.

- **Harm removed.** A project could appear to be moving while all its steps were on hold or only a measurement was due.
- **Smallest change.** Use the same wait labels on the Work page and in the project summary. Put work ahead of these waits and mark which rows count as moving.
- **Left out on purpose.** The verdict and every restart stay as they are. Only the words, the order and which rows count as moving change.
- **Over-block and under-block.** An open automatic check keeps a measurement alone from making the project look held.
- **Failure.** The summary can report an unreadable check separately from incomplete evidence or lack of verified progress.
- **Does the server wait?** This adds no delay. A wait with no readable date can still show its reason.
- **Layer and authority.** The display does not decide whether to restart work or ask a question. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The summary formats dates in the configured time zone and falls back to local time.
- **External surfaces.** The project summary adds stateWords, activity and progressWords. The Work page keeps its existing state field. Both lists put moving work before waits. Beyond that their orders are their own.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

- **Searched:** The Work route and the project summary both read project checks.
- **Found:** Work already described held steps and dated waits.
- **Difference:** The summary now shares those words and both views recognize pending measurements.

### Constitution check

One completed run on 1 January 2027 at 09:33 Pacific, 113 standards, one possible point, answered.

- **Can a dated wait of the agents hide a decision the person still owes (Verify the State, Not Its Symbol)?** Only the short status line names one of the two waits, and it names the same one as before this change. The sign that a project needs the person is taken from the recorded wait itself and not from that line. So the row stays marked as needing them, and its place and its question stay as they are. This change only brings the same line to the summary that agents read.

### Framework generality

The server prepares the same labels regardless of the framework running the project.

## Member: Work shows recent activity and keeps the purpose of the project

- **Harm:** A project could look quiet while work was under way. A smaller task could also replace the project description when both shared a conversation.
- **Smallest change:** Include a current goal based on tool results even without a message from you. When the project list supplies the purpose, prefer an active parent description over its part in the same conversation.
- **Left out on purpose:** The audience, age and length rules for the note stay in place. A message arriving alone still does not count as work. The note does not set the purpose of the project.

### Summary of the change

The Work page accepts recent tool activity without a preceding message. It also keeps a task from displacing its active parent’s description in the same conversation.

### Decision-point inventory

The newest eligible work supplies the time. The note expires after three hours. The activity label can reflect work for longer.

### 1. Over-block

A parent with no description does not suppress its part’s description.

### 2. Under-block

An incoming message alone cannot supply a current work note. The existing audience check still applies. Work older than three hours loses its note, while the project can still read as moving for up to a day.

### 3. Level-of-abstraction fit

Simplest sound route: The route already selects the newest work and builds the descriptions for each conversation.

### Framework generality

The route uses the recorded source of the goal regardless of which framework produced it.

### 4. Signal and authority

The page changes no permission and makes no decision to finish a project. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The page compares timestamps and project relationships. It asks for no new judgment.

### 5. Interactions

Tracked rows keep their own goal. The parent preference applies where the project list supplies the description.

### 6. External surfaces

The existing project row can show a more recent note, an updated activity label and the parent purpose.

### 7. Multi-machine posture

The page uses the summaries available on the serving computer. This adds no copying between computers.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Recent work can appear without a new message while the project purpose stays separate. Without the change, an otherwise quiet project misses its recent work and stays quiet. The Work request omits the note, and the project list can show an older finished task instead of the newer goal. A part listed last replaces the parent description.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Reading the page starts no job and writes no record.

### Evidence pointers

tests/e2e/project-roster-inventory-alive.test.ts, tests/e2e/work-projects-alive.test.ts and tests/unit/work-projects-read.test.ts. Without the change, an otherwise quiet project misses its recent work and stays quiet. The Work request omits the note, and the project list can show an older finished task instead of the newer goal. A part listed last replaces the parent description.

### Seen before

- **Searched:** The Work route selects a description and a recent work note separately.
- **Found:** It already compared finished work with a current goal, but excluded work without a message.
- **Difference:** The same comparison now includes that work, and a part cannot displace its active parent’s description in the same conversation.

### Constitution check

One completed run on 1 January 2027 at 09:34 Pacific, 113 standards, three possible points, all answered.

- **Are the three hours of the note and the day of “Moving” justified (Judgment Within Floors)?** Both limits stand on main already and this change moves neither. They decide only what a line on the page says. They stop no work and end no project. What does change is that more real work falls inside them, so fewer running projects look quiet.
- **Is work without a tool result left out (Verify the State, Not Its Symbol)?** Yes, as before. A goal without any tool result may only repeat what a message asked for, and the page would then report a wish as work. When such a stretch ends, its finished summary still counts. The paper says plainly that a note does not prove that work is finished or still under way.
- **Can two machines show the same project differently (Always a Multi-Machine Entity)?** They can, as before, because each machine reads the summaries it has. This change adds no new store and makes that difference no larger. A row without a note shows none and claims nothing in its place.

### Second-pass review

**Reviewer:** Instar Dashboard Makeover read the code, Jobs and Projects read whether it does what was ordered, both by 1 January 2027. Neither wrote any of the code or the cases, and neither ran the tests. Jobs and Projects gave the order and finished this record.

**Verdict:** PASS

1. Work without a message of the person was left out on purpose before. It kept the page to the person’s own projects. Every row now comes from their project list, so the reason is gone.
2. A message that only arrived is still no work. The source of the goal has to be a tool result.
3. The check who may see a conversation is unchanged. The server case shows one conversation with a note and one that stays without.
4. A part never replaces the words of its active parent in the same conversation, whichever record comes last. A parent without words, a paused one, or one in another conversation leaves the part its own words.
5. Tracked projects keep their own goal. The rule for parent and part applies only where the project list supplies the words.
6. The note goes after three hours. The state “Moving” has its own, longer limit, so a project can read as moving without a note.

Tier 1. Runtime file: src/server/workProjectsRoutes.ts. Test file: tests/e2e/project-roster-inventory-alive.test.ts, tests/e2e/work-projects-alive.test.ts and tests/unit/work-projects-read.test.ts.

- **Harm removed.** A project could look quiet while work was under way. A smaller task could also replace the project description when both shared a conversation.
- **Smallest change.** Include a current goal based on tool results even without a message from you. When the project list supplies the purpose, prefer an active parent description over its part in the same conversation.
- **Left out on purpose.** The audience, age and length rules for the note stay in place. A message arriving alone still does not count as work. The note does not set the purpose of the project.
- **Over-block and under-block.** The page still leaves out notes on paused and finished projects and in shared conversations.
- **Failure.** If reading the work fails, the row can still appear without a note.
- **Does the server wait?** The page reads existing summaries without waiting for a new message.
- **Layer and authority.** The page changes no permission and makes no decision to finish a project. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page uses the summaries available on the serving computer. This adds no copying between computers.
- **External surfaces.** The existing project row can show a more recent note, an updated activity label and the parent purpose.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

- **Searched:** The Work route selects a description and a recent work note separately.
- **Found:** It already compared finished work with a current goal, but excluded work without a message.
- **Difference:** The same comparison now includes that work, and a part cannot displace its active parent’s description in the same conversation.

### Constitution check

One completed run on 1 January 2027 at 09:34 Pacific, 113 standards, three possible points, all answered.

- **Are the three hours of the note and the day of “Moving” justified (Judgment Within Floors)?** Both limits stand on main already and this change moves neither. They decide only what a line on the page says. They stop no work and end no project. What does change is that more real work falls inside them, so fewer running projects look quiet.
- **Is work without a tool result left out (Verify the State, Not Its Symbol)?** Yes, as before. A goal without any tool result may only repeat what a message asked for, and the page would then report a wish as work. When such a stretch ends, its finished summary still counts. The paper says plainly that a note does not prove that work is finished or still under way.
- **Can two machines show the same project differently (Always a Multi-Machine Entity)?** They can, as before, because each machine reads the summaries it has. This change adds no new store and makes that difference no larger. A row without a note shows none and claims nothing in its place.

### Framework generality

The route uses the recorded source of the goal regardless of which framework produced it.

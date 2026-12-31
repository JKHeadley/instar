# Side-Effects Review — Group: projects show their next step and a late check, and long histories stay whole

**Version / slug:** `group-projects-say-what-comes-next`

**Change class:** correction — corrects: observed: on 30 December 2026 the next step of 39 of 40 projects stood on record, and only 9 of 40 project pages showed any day; a project journal copied into a single file became incomplete to its reader above 64 MiB; on 29 December 2026 a session was asked about each quiet request card in a letter of its own, also while the promise behind the card had its next day still ahead, and cards whose promise was already delivered got the words that nothing had been written; on December 29, 2026, two project summaries showed a check deadline earlier than the latest inspection — surface: the page with the numbers of one project and project history on a receiving computer and the letters a session gets about request cards it holds and the Work page and project summary now use the scheduled check time and identify overdue checks

1. **Harm, one per member:** (1) The next steps of the projects were written down, but the page of a project never showed them. On most pages the owner read "No date" where a day was known. (2) A receiving computer wrote the whole project history from another computer into one file. Once that file grew past 64 MiB, a takeover could report an incomplete history. (3) A request card stays with the session that took it on, and that session gets a letter when nothing is written on the card for a while. Each card wrote its own letter, also before the day the session had promised, and a card whose promise was delivered was not asked whether the whole request is done. (4) The summary of a project could show a check time that lay before the latest inspection. A time that had passed could also stand there as the next check.
2. **Smallest change:** (1) One line under the verdict of a project page: the next step in the words of its record, with its day. LIVE: with the installation, on a computer that holds the record. (2) The receiver closes each project file before the next row would take it past 8 MiB, names it after its last sequence number and goes on in a new file. LIVE: with the installation. (3) The look that writes these letters reads the promised day first, gathers what is due for one conversation and writes one letter a day. LIVE: with the installation, where request cards are switched on. (4) The scheduled time is worked out from the latest inspection, as the scheduler does it. A time that has passed is called overdue, and an exact match is due now. LIVE: with the installation.
3. **Left out:** (1) Numbers, colours, goals, pictures and the overview. The box "Due" still speaks about the goal of the number, so it may say "No date" while the next step has a day. (2) The way the history is sent, other journals, project decisions, the separate record of an outage opening and the limits of the reader. (3) What a person does on a card comes first, as before. No card is closed by this change, and no person gets a message. (4) When a session may be started, how often is checked, the limits on restarts, requests by hand and the state of a project.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Each project's page shows its next step and the day for it | group-projects-say-what-comes-next.md | upgrades/side-effects/projects-say-what-comes-next.eli16.md |
| A long project journal stays readable on another computer | group-projects-say-what-comes-next.md | upgrades/side-effects/projects-say-what-comes-next.eli16.md |
| Quiet request cards ask in one letter a day, and not before the promised day | group-projects-say-what-comes-next.md | upgrades/side-effects/projects-say-what-comes-next.eli16.md |
| The Work page shows when an automatic project check is due | group-projects-say-what-comes-next.md | upgrades/side-effects/projects-say-what-comes-next.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each is a small correction around projects and requests, and no file is shared, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the page of a project a revert does. For the copied history a revert does, with the care named under Rollback. For the request cards a revert does. For the check line a revert does.

## Side-effects questions

1. **Over-block:** A record that breaks one of its rules gives no line for that project, even when its other steps are fine. If the file that names the generation is lost and a later split ends at the same number, the receiver stops that copy and says why. A card that falls due shortly after a letter waits for the letter of the next day. A pause still hides the time of the check.
2. **Under-block:** The day is the one in the record; nobody checks on the page whether it will hold. A copy that is already over 64 MiB stays incomplete until it is set aside and fetched again. After a restart one more last letter can go out before a hold on a card ends. The page says that a check is late, but not why.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The line with the next step starts nothing and allows nothing. The copied history gives no new authority. The letters about request cards close nothing. The check line starts no session. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The numbers of the page never depend on the record of the steps. When the sender starts a new history, all parts of the old copy are put aside first. The letters read the promises that exist and change none of them. The time of the check is shown apart from the permission to start a session.
6. **External surfaces:** The page of one project at phone and desktop width; None on a page; the files of the copied history on a receiving computer; The letters to sessions of the agent; no page and no message to a person; The check line of an opened project on the Work page and the summary of a project.
7. **Multi-machine posture:** The next step is read from the record of the computer that answers; a computer without the record shows no line. Every receiving computer needs this version, best before 12 January 2027; the sending side is unchanged. Only the computer that leads writes the letters about request cards; the time of a reminder stands in the shared record. Each computer uses its own project history for the check line; where the schedule is unknown, no time is shown.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the line on the page of a project is gone; no data has changed. After a revert an older receiver can leave old parts of a copied history beside new ones when the sender starts anew; such a copy is set aside and fetched again before it is used. After a revert each request card writes its own letters again; reminders on record stay valid. After a revert the check line can name a time that has passed as the next one.

## Framework generality

The page of a project is the same for every agent program. The copied history belongs to the server and is the same for every agent program. The letters about request cards are written by the server and are the same for every agent program. The check line on the Work page is the same for every agent program.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the three planned cases fail. With it all 729 cases of the 26 named files pass, none skipped.
- Without the change exactly the five planned cases fail. With it all 19184 cases of the 171 named files pass; two more are switched off on main already.
- Without the change exactly the five planned cases fail. With it all 19601 cases of the 162 named files pass, none skipped.
- Without the change exactly the six planned cases fail. With it all 19760 cases of the 154 named files pass; ten more are switched off on main already.

## 6b. Operator-surface quality

The page of a project gets one line of text. No page for the copied history changes. No page for the request cards changes. The check line of an opened project has other words.

## 6c. Delight the user

You see what comes next in a project and when, and your agent spends fewer letters on reminding itself.

The pictures come from a real browser with invented content.

The page of one project, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/project-page-next-step/before-390.png
- After: upgrades/side-effects/shots/project-page-next-step/after-390.png

- Before: upgrades/side-effects/shots/project-page-next-step/before-1280.png
- After: upgrades/side-effects/shots/project-page-next-step/after-1280.png

An opened project on the Work page:

- Before: upgrades/side-effects/shots/project-check-deadline/before.png
- After: upgrades/side-effects/shots/project-check-deadline/after.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The record of the steps is read when the page is opened. The copied history is written when rows arrive, as before. The look at request cards runs as often as before and writes fewer letters. The checks of the projects run as often as before.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - Each project's page shows its next step and the day for it: 2026-12-28 #5604 "The metrics page counts projects without numbers apart"; 2026-12-29 #5680 "A project page says when its first number comes"; 2026-12-27 #5521 "Every project shows numbers the server measured itself".
  - A long project journal stays readable on another computer: Earlier landed changes: none near. Words searched: receiver, archive, mib, journal, computer, readable, quarantined, sequence.
  - Quiet request cards ask in one letter a day, and not before the promised day: 2026-12-29 #5633 "A session that holds a card and says nothing gets one reminder"; 2026-12-26 #5331 "A promise made before a stop does not start the conversation again"; 2026-12-29 #5646 "A letter does not go to a session that has ended".
  - The Work page shows when an automatic project check is due: 2026-12-29 #5666 "Show the same wake interval that the project scheduler uses"; 2026-12-28 #5543 "See when a project step is overdue".
- **Differs:** The step stood in the record already; now the page of the project shows it. Other journals were split into files already; now the copied project history is too. The letters were there; now they are one a day and know the promised day. The scheduler knew the right time already; now the page uses the same calculation.

## Constitution check

Checked for each change by 30 December 2026 (one check for the next step; one check for the copied history; one check for the request cards; one check for the time of the next check), every run completed; every point is answered in the member's record: One completed check for the next step with four points; one led to a change, three are answered in the record, One completed check for the copied history; its one point was answered and accepted, One completed check for the request cards with six points; one led to a more exact text, five are kept with their reasons, One completed check for the time of the next check; its points are answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/project-page-next-step/before-390.png, upgrades/side-effects/shots/project-page-next-step/after-390.png, upgrades/side-effects/shots/project-page-next-step/before-1280.png, upgrades/side-effects/shots/project-page-next-step/after-1280.png, upgrades/side-effects/shots/project-check-deadline/before.png, upgrades/side-effects/shots/project-check-deadline/after.png. Before, the number follows directly under "Getting closer, on time". After, a grey line stands between them: "Next: Plant the hedge and oil the gate, January 4 at 8 PM"; on the phone it takes two rows. The project in the pictures is invented. Before, the line says "next check today 14:00" with the button "Ask for an update" beside it. After, it says "automatic check overdue since today 14:00", and the button stands below the longer line. The project in the pictures is invented.

## Member: Each project's page shows its next step and the day for it

- **Harm:** The owner was told that every active project has a goal, a number and a next step with a day. The steps were written down, but the page of a project never showed them. On most pages the owner read "No date" where a day was known.
- **Smallest change:** one line under the verdict of a project page: the next step in the words of its record, with its day.
- **Left out on purpose:** numbers, colours, goals, pictures, the overview, the pinned link and the watch over all projects. The box "Due" still speaks about the goal of the number, so it may say "No date" while the next step has a day.

### Summary of the change

projectMomentumWatch.ts shares its reader of a row and gets nextStep. ProjectMetricsService.ts reads the record for one project. projectMetricsRoutes.ts adds the step to the answer for one project. The model of the page writes the line, and the page shows it. The guide for agents names the record.

### Decision-point inventory

Which step is the next one? A fixed rule decides it: the nearest day ahead, else a step without a day. No model is asked and nothing is stored.

### 1. Over-block

Nothing is refused. At most a line is missing.

### 2. Under-block

A step that is out of date but has a day ahead is shown. The page cannot know that the plan has changed.

### 3. Level-of-abstraction fit

Simplest sound route: the reader of the record already checks each row, so the choice stands beside it and not in the page.

### Framework generality

The line is made by the server and the page, the same for every program a session runs in.

### 4. Signal and authority

No new authority. Only the screens of the owner and the agent itself get this answer, as before; it already holds the goal and the words of the purpose. Everybody else is refused before any step is read. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model is used.

### 5. Interactions

The watch over all projects uses the same reader and keeps its own choice, late steps included. The list of all projects and the answer to another machine do not carry the step.

### 6. External surfaces

The page of one project at a phone width and at a desktop width. It was looked at before and after the change with an invented project: a step with a day, one without, the longest kind of step, and none.

### 6b. Operator-surface quality

One line is new on the page of a project, right under the verdict: the next step and its day. Before, the page said how the numbers stand and never what comes next.

### 6c. Delight the user

A person who asks "and what happens next?" finds the answer where they are already looking.

1. Clear visual hierarchy: the verdict still leads in its colour. The new line is small and grey, and the number with its picture follows.
2. One obvious next action: there is nothing to do; the line only tells.
3. Calm spacing and type: an existing style is used. On a phone a usual step takes two lines and the longest kind takes four, and the dial with its value stays on the first screen.
4. No internal ids or raw formatting: the day is written as a person says it, January 4.
5. A missing day is said in words, "no day yet".

The pictures show an invented project.

One project page. Phone

- Before: upgrades/side-effects/shots/project-page-next-step/before-390.png

![Before: One project page. Phone](shots/project-page-next-step/before-390.png)

- After: upgrades/side-effects/shots/project-page-next-step/after-390.png

![After: One project page. Phone](shots/project-page-next-step/after-390.png)

One project page. Computer

- Before: upgrades/side-effects/shots/project-page-next-step/before-1280.png

![Before: One project page. Computer](shots/project-page-next-step/before-1280.png)

- After: upgrades/side-effects/shots/project-page-next-step/after-1280.png

![After: One project page. Computer](shots/project-page-next-step/after-1280.png)

### 7. Multi-machine posture

The step is read from the record of the machine that answers. A machine without the record shows no line. Another machine cannot hand in a step.

### 8. Rollback cost

Revert the commit. The line is gone, and no data has changed.

### Conclusion

A page answers what comes next, and it says so when there is no day. To be looked at after the installation, by 3 January 2027 at 18:00, a recorded task of the session that built it: every project page is read again. Counted are the pages that show their next step, out of the projects whose record holds a step still ahead. On 30 December it was none of 39, because no page showed the words of a step.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The line follows the record. When a day passes, the next step takes its place at the next opening.

### Evidence pointers

tests/unit/project-metrics-model.test.ts, tests/integration/project-metrics-purpose.test.ts, tests/e2e/project-metrics-alive.test.ts. To be looked at after the installation, by 3 January 2027 at 18:00, a recorded task of the session that built it: every project page is read again. Counted are the pages that show their next step, out of the projects whose record holds a step still ahead. On 30 December it was none of 39, because no page showed the words of a step.

### Seen before

- **Searched:** everything that reads the record of the steps, the answer behind the project page, and the way the words of the owner reach that page.
- **Found:** one reader of the record exists, in the watch over all projects. It checks every row and picks one step.
- **Used again:** that reader and its checks, now shared by both; the way the purpose of a project joins the answer; an existing style of the page.
- **Differs:** the watch also names a step whose day has passed, because it reports what is late. The page never calls such a step the next one.
- **Honest limits:** the page shows what stands in the record. Nobody checks here whether the step is a good one, and a step whose day has passed is not shown by this line, even when it is still open. The watch over all projects names it as late.

### Constitution check

One completed run on the record on 30 December 2026 at 20:11 Pacific, 113 standards, 4 possible points, all answered here:

- **A step whose day has passed may still be the next thing to do (Judgment Within Floors):** true, and a stated limit. This line promises what comes next, with a day that can still be kept. A late step is not lost: the watch over all projects names it as late. The code reviewer was asked whether the page should show it too.
- **The step comes from the machine that answers (Always a Multi-Machine Entity):** true, and a stated limit. The purpose of a project on the same page is read in the same way. A machine without the record shows no line, never a wrong one.
- **The planned count compared two different things (Quantitative Claims Must Bind a Subject):** right, and changed. The paper now counts pages that show their next step, out of the projects that have one on record. Before the change it was none of 39.
- **Who may read the step (An Instar Agent Always Serves a Team):** answered. Only the screens of the owner and the agent itself get this answer, and it already holds the goal and the purpose. The case on the route shows that a stranger is refused and that an unknown project gives no word of its step.

### Second-pass review

**Reviewer:** Project Momentum, a session that did not write the change and that owns the record of the steps, on 30 December 2026.

**Verdict:** PASS

1. The choice of the watch over all projects was compared before and after the change: 212 results over real and broken rows at four times, all the same.
2. The first form took any date in the words of a step for its deadline. "Review the December 28 report" then showed no day, with or without a deadline. The day now comes from the record alone, and both cases are in the test.
3. The reviewer decided what the page shows when every dated step has passed: a step without a day, marked as such, and no line when only passed steps are left.
4. The dates were tried in three time zones, and on the 41 steps on record that day: no day stands twice.
5. The route checks who asks and whether the project is on the list before it reads a step.

**Pictures:** all four final pictures were **opened by a second reviewer**, Dashboard Makeover, a session that did not write the change, on 30 December 2026. PASS. The step and its day are fully readable, on two lines on a phone and on one line on a computer. The verdict stays prominent, and the dial with its value stays visible at both widths. In the longest kind of step, looked at in an earlier round, the dial and its value still fit on the first screen of a phone; the caption below them does not. All names and numbers in the pictures are invented.

- Before: upgrades/side-effects/shots/project-page-next-step/before-390.png
- After: upgrades/side-effects/shots/project-page-next-step/after-390.png
- Before: upgrades/side-effects/shots/project-page-next-step/before-1280.png
- After: upgrades/side-effects/shots/project-page-next-step/after-1280.png

Tier 1. Runtime file: src/server/projectMomentumWatch.ts, src/server/ProjectMetricsService.ts, src/server/projectMetricsRoutes.ts, dashboard/console/project-metrics-model.js, dashboard/console/project-metrics.js, src/data/awareness/project-metrics.md. Test file: tests/unit/project-metrics-model.test.ts, tests/integration/project-metrics-purpose.test.ts, tests/e2e/project-metrics-alive.test.ts.

- **Harm removed.** The owner was told that every active project has a goal, a number and a next step with a day. The steps were written down, but the page of a project never showed them. On most pages the owner read "No date" where a day was known.
- **Smallest change.** One line under the verdict of a project page: the next step in the words of its record, with its day.
- **Left out on purpose.** Numbers, colours, goals, pictures, the overview, the pinned link and the watch over all projects. The box "Due" still speaks about the goal of the number, so it may say "No date" while the next step has a day.
- **Over-block and under-block.** A record that breaks one of its rules, for example a step without words, gives no line for that project, even when its other steps are fine. The watch already names such a row.
- **Failure.** Every doubt leads to no line. The numbers never depend on the record.
- **Does the server wait?** Nothing waits. The record is a small file of at most 256 kB and is read when the page is opened.
- **Layer and authority.** No new authority. Only the screens of the owner and the agent itself get this answer, as before; it already holds the goal and the words of the purpose. Everybody else is refused before any step is read. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The step is read from the record of the machine that answers. A machine without the record shows no line. Another machine cannot hand in a step.
- **External surfaces.** The page of one project at a phone width and at a desktop width. It was looked at before and after the change with an invented project: a step with a day, one without, the longest kind of step, and none.
- **Rollback.** Revert the commit. The line is gone, and no data has changed.
- LIVE: on with the installation

### Seen before

- **Searched:** everything that reads the record of the steps, the answer behind the project page, and the way the words of the owner reach that page.
- **Found:** one reader of the record exists, in the watch over all projects. It checks every row and picks one step.
- **Used again:** that reader and its checks, now shared by both; the way the purpose of a project joins the answer; an existing style of the page.
- **Differs:** the watch also names a step whose day has passed, because it reports what is late. The page never calls such a step the next one.
- **Honest limits:** the page shows what stands in the record. Nobody checks here whether the step is a good one, and a step whose day has passed is not shown by this line, even when it is still open. The watch over all projects names it as late.

### Constitution check

One completed run on the record on 30 December 2026 at 20:11 Pacific, 113 standards, 4 possible points, all answered here:

- **A step whose day has passed may still be the next thing to do (Judgment Within Floors):** true, and a stated limit. This line promises what comes next, with a day that can still be kept. A late step is not lost: the watch over all projects names it as late. The code reviewer was asked whether the page should show it too.
- **The step comes from the machine that answers (Always a Multi-Machine Entity):** true, and a stated limit. The purpose of a project on the same page is read in the same way. A machine without the record shows no line, never a wrong one.
- **The planned count compared two different things (Quantitative Claims Must Bind a Subject):** right, and changed. The paper now counts pages that show their next step, out of the projects that have one on record. Before the change it was none of 39.
- **Who may read the step (An Instar Agent Always Serves a Team):** answered. Only the screens of the owner and the agent itself get this answer, and it already holds the goal and the purpose. The case on the route shows that a stranger is refused and that an unknown project gives no word of its step.

### Framework generality

The line is made by the server and the page, the same for every program a session runs in.

## Member: A long project journal stays readable on another computer

- **Harm:** a receiving computer wrote the entire project history from another computer into one file. Once it grew past 64 MiB, a takeover could report an incomplete history.
- **Smallest change:** the receiver closes each project file before the next row would take it past 8 MiB. It names that file after its last sequence number and continues in a new file.
- **Left out on purpose:** the sending format, other journals, project decisions, the separate record of an outage opening and the reader limits stay as they were.

### Summary of the change

A computer taking over project work needs a readable copy of the project history. The old receiver could eventually write a file larger than the reader accepts.

### Decision-point inventory

The receiver checks the last complete row on restart, moves all parts before accepting a replacement and keeps quarantined parts by generation.

### 1. Over-block

If the file identifying the generation is lost and a later split ends at the same sequence number, the receiver reports “project archive already exists” and stops that copy. Set the affected copy aside and fetch it again.

### 2. Under-block

A complete line can reach a peer while the sending disk is still confirming it. A missing separate outage opening is not reconstructed. The reader still cannot prove that a remote machine sent every row.

### 3. Level-of-abstraction fit

Simplest sound route: use the existing archive reader and move the whole current file at a row boundary.

### Framework generality

The receiver runs in the server for every session framework. The change uses the same journal layout for Claude Code, Codex and Gemini.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A restarted receiver checks the newest archive if the current file is absent or its first row was torn. Older senders keep using the same sequence numbers. The receiver keeps the existing number of quarantined generations.

### 6. External surfaces

The replication format and existing status messages stay the same. No screen or visual layout changes.

### 7. Multi-machine posture

Update every receiving computer before 12 January 2027. The sender still sends numbered rows. The receiver confirms each file before acknowledging its rows. A copy between 8 and 64 MiB becomes one archive at the next row. A copy already over 64 MiB remains incomplete and needs to be set aside and fetched again.

### 8. Rollback cost

Reverting stops new rotations. After rotation, an older receiver can leave old pieces beside new ones when the sender replaces its history. Before using such a copy, set it aside and fetch a fresh one from the sender.

### Conclusion

Rotation keeps future copies within the per-file read limit without rewriting the original journal. The reproduction writes 1,081 numbered rows to a disposable copy totalling more than 64 MiB. It checks every sequence number and both ends of the history.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Only incoming rows trigger a split. There is no timer or independent retry loop.

### Evidence pointers

tests/unit/JournalSyncApplier.test.ts. The reproduction writes 1,081 numbered rows to a disposable copy totalling more than 64 MiB. It checks every sequence number and both ends of the history.

### Seen before

The local writer already rotates this journal. The peer reader already finds numbered archives. The receiver previously appended to a single file and recovered its position from that file alone.

### Constitution check

One completed run checked 113 standards. Rule 78 raised one question about manual recovery. The ordinary split, restart and replacement require no intervention. An existing copy above 64 MiB still causes an incomplete reading. A collision after loss of generation metadata refuses the append instead of overwriting an archive. It logs the collision and records peer-record-append-failed. A collision alone need not make existing rows unreadable.

The agent handles recovery. It checks that the sender still has the history, renames the affected copy to preserve it and lets the receiver fetch it again. The user has nothing to remember. Replacing a copy without that check could destroy the only remaining history. Constitutional review accepted this limit. The size check covered only one receiving computer. If either exceptional case is observed in operation, automatic recovery should be assessed separately.

### Second-pass review

**Reviewer:** Small Failures and Project Momentum, independent of the builders.

**Verdict:** PASS on the revised code and on the meaning of the change. Small Failures read the difference against the first draft. Project Momentum checked the five planned cases and replayed the outage decision on disposable files.

The revision leaves removal tools and judgment history alone. A copy from an older version moves whole at the next row. Losing the generation file and reaching a previously used archive number can stop the copy until it is set aside. With a separate opening record, the original and the copy both accepted one judgment after closure. Without that record the copy accepted none. Rotation does not restore missing evidence. The replay did not exercise a live takeover.

Tier 1. Runtime file: src/core/JournalSyncApplier.ts. Test file: tests/unit/JournalSyncApplier.test.ts.

- **Harm removed.** A receiving computer wrote the entire project history from another computer into one file. Once it grew past 64 MiB, a takeover could report an incomplete history.
- **Smallest change.** The receiver closes each project file before the next row would take it past 8 MiB. It names that file after its last sequence number and continues in a new file.
- **Left out on purpose.** The sending format, other journals, project decisions, the separate record of an outage opening and the reader limits stay as they were.
- **Over-block and under-block.** If the file identifying the generation is lost and a later split ends at the same sequence number, the receiver reports “project archive already exists” and stops that copy. Set the affected copy aside and fetch it again.
- **Failure.** A failed move holds incoming rows until the old parts can be put aside. A failed disk confirmation leaves the acknowledged position at the confirmed prefix.
- **Does the server wait?** Copying waits for the local disk to confirm each file. No network round trip is added.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Update every receiving computer before 12 January 2027. The sender still sends numbered rows. The receiver confirms each file before acknowledging its rows. A copy between 8 and 64 MiB becomes one archive at the next row. A copy already over 64 MiB remains incomplete and needs to be set aside and fetched again.
- **External surfaces.** The replication format and existing status messages stay the same. No screen or visual layout changes.
- **Rollback.** Reverting stops new rotations. After rotation, an older receiver can leave old pieces beside new ones when the sender replaces its history. Before using such a copy, set it aside and fetch a fresh one from the sender.
- LIVE: To be looked at after the installation: check the first rotation and the next advertised sequence on a receiving computer.

### Seen before

The local writer already rotates this journal. The peer reader already finds numbered archives. The receiver previously appended to a single file and recovered its position from that file alone.

### Constitution check

One completed run checked 113 standards. Rule 78 raised one question about manual recovery. The ordinary split, restart and replacement require no intervention. An existing copy above 64 MiB still causes an incomplete reading. A collision after loss of generation metadata refuses the append instead of overwriting an archive. It logs the collision and records peer-record-append-failed. A collision alone need not make existing rows unreadable.

The agent handles recovery. It checks that the sender still has the history, renames the affected copy to preserve it and lets the receiver fetch it again. The user has nothing to remember. Replacing a copy without that check could destroy the only remaining history. Constitutional review accepted this limit. The size check covered only one receiving computer. If either exceptional case is observed in operation, automatic recovery should be assessed separately.

### Framework generality

The receiver runs in the server for every session framework. The change uses the same journal layout for Claude Code, Codex and Gemini.

## Member: Quiet request cards ask in one letter a day, and not before the promised day

- **Harm:** A request card stays with the session that took it on. When nothing is written on it for a while, that session gets a letter. Each card wrote its own letter, whatever the session had promised. A session with several cards read the same letter several times and was asked before the day it had named. When the promise was already delivered, the letter did not ask the one useful question, whether the whole request is done, so finished requests stayed open.
- **Smallest change:** the look that already writes these letters reads the promised day first, gathers what is due for one conversation, and writes one letter a day.
- **Left out on purpose:** What a person does on a card comes first, as before. A card that waits for a person is not asked about. A card whose session has ended and that has no day ahead is handed on as before. A hold still ends only after its letter has arrived. No card is closed by this change, no setting is added, and no person gets a message.

### Summary of the change

WorkBoardRequestGate.ts reads the days and the state of the promises on a card. WorkBoardRuntime.ts gathers the due cards by conversation and writes one letter. WorkBoardService.ts lets a second reminder be recorded after a promised day has passed.

### Decision-point inventory

Is this card due, and with which sentence? The code decides it from stored facts: the last word on the card, the promised day, the last reminder, and whether every promise is delivered. The session judges whether the request is done.

### 1. Over-block

A card with a promised day far ahead is not asked about until then, and it stays with its session. It is visible on the board the whole time, and a person can act on it at any moment.

### 2. Under-block

A day that stands only in the words of a promise and in no date field is not seen. Such a card is asked about as before.

### 3. Level-of-abstraction fit

Simplest sound route: The pass that already looks at every held card is the one place that knows all cards of a session, so the letters are joined there.

### Framework generality

The letters are written by the server and are the same for every program a session runs in.

### 4. Signal and authority

No new authority. The change closes nothing and approves nothing. It asks later and less often. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added.

### 5. Interactions

The records written by one look share the same limit as before. When it is used up, the remaining cards wait for the next letter. One hold can still be lifted at each look, for a session that has ended or a person's act.

### 6. External surfaces

No page changes. The letters go to sessions of the agent, never to a person.

### 7. Multi-machine posture

Only the machine that leads writes these letters, as before. It reads its own promises first and then the copies of those kept elsewhere. A promise it cannot read supplies no day. The time of a reminder stands in the shared record, so a new leader does not write it again.

### 8. Rollback cost

Revert the commit. Each card then writes its own letters again. Reminders already recorded stay valid and need no repair.

### Conclusion

The session is asked when an answer is due, in one letter, with the question that fits the card. The listed cases show both rules before the merge. In addition, the session that ordered this looks after the installation at all letters about quiet cards of one day, at most one for each conversation, and whether a card with a promised day ahead was left in peace.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The sequence ends: one reminder, then the last letter, then the hold ends and the card goes to another session. Only a last letter that never arrives is written again, once a day, while the session is alive.

### Evidence pointers

tests/unit/agent-work-cards-runtime.test.ts. The listed cases show both rules before the merge. In addition, the session that ordered this looks after the installation at all letters about quiet cards of one day, at most one for each conversation, and whether a card with a promised day ahead was left in peace.

### Seen before

- **Searched:** the pass that looks at held cards, the record of reminders, the link between a card and its promises, and the letter program.
- **Found:** every card had a reminder and a last letter of its own. The promises stood on the card, but their days were not read.
- **Used again:** the stored reminder record, the link from card to promise, the program that sends letters and the one that says whether a letter arrived.

### Constitution check

One completed run on 30 December 2026 at 20:55 Pacific, 113 standards, 6 possible points. One led to a more exact text, five are kept:

- **One letter a day can delay a card that falls due just after it (Judgment Within Floors):** kept. The harm was seen: a session was asked again and again in single letters. The letter is a question to the session and holds nothing up. A person's act on the card is taken up at once, outside this limit.
- **Only one hold is lifted at each look (Judgment Within Floors):** kept, this is the behaviour of today and not part of the change. The next look follows shortly after.
- **Reminders without an end (No Unbounded Self-Action):** the text was not exact and now is. There is one reminder, then one last letter, then the hold ends. Only a last letter that never arrives is written again, once a day, and that stops when the session ends.
- **A promise that cannot be read counts as having no day (Verify the State, Not Its Symbol):** kept on purpose. The cost is a letter that comes too early. The other way round, an unreadable promise would let a card rest without an end.
- **The receipt of a last letter is lost at a restart:** kept, and named in this paper. The letter is written again. No hold ends without a receipt.
- **A look after the installation (No Deferrals):** the work is complete and its cases run before the merge. The look at real letters comes in addition, and the text says so now.

### Second-pass review

**Reviewer:** echo-jobs-projects-and-one-source-of-truth, a session that did not write the code, on 30 December 2026. It wrote the order for this change and these papers.

**Verdict:** PASS on the code and its meaning, on the second version

1. The reviewer read the whole difference and the parts around it: the pass over held cards, the reminder record, the state of a letter, and the promises linked to a card.
2. First version: when a session had moved the promised day and that day passed, the old reminder still counted, and the first letter said that the hold ends. Changed: after such a day a reminder comes first again.
3. First version: only one of four date fields was read. Changed: when the next update has no date, the earliest of the other three counts.
4. The last letter had lost the request to write down where an unfinished part lies. It is back.
5. The reviewer accepts that the receipt of a last letter is kept in memory. A restart can cost one more letter and never ends a hold without one.
6. A person's act still comes first, and a card that waits for a person is not asked about.
7. The reviewer ran no tests. The test runs, the type check and the code rules are listed apart.

Tier 1. Runtime file: src/core/WorkBoardRuntime.ts, src/core/WorkBoardRequestGate.ts and src/core/WorkBoardService.ts. Test file: tests/unit/agent-work-cards-runtime.test.ts.

- **Harm removed.** A request card stays with the session that took it on. When nothing is written on it for a while, that session gets a letter. Each card wrote its own letter, whatever the session had promised. A session with several cards read the same letter several times and was asked before the day it had named. When the promise was already delivered, the letter did not ask the one useful question, whether the whole request is done, so finished requests stayed open.
- **Smallest change.** The look that already writes these letters reads the promised day first, gathers what is due for one conversation, and writes one letter a day.
- **Left out on purpose.** What a person does on a card comes first, as before. A card that waits for a person is not asked about. A card whose session has ended and that has no day ahead is handed on as before. A hold still ends only after its letter has arrived. No card is closed by this change, no setting is added, and no person gets a message.
- **Over-block and under-block.** A card that falls due shortly after a letter waits for the letter of the next day.
- **Failure.** An unreadable promise or day counts as no day, so the card is asked about as before. A letter that does not arrive ends no hold and is written again a day later. The receipt of a last letter is kept in memory: after a restart one more last letter can go out before a hold ends.
- **Does the server wait?** The look waits for nobody. A letter is sent beside it, and its receipt is read at a later look.
- **Layer and authority.** No new authority. The change closes nothing and approves nothing. It asks later and less often. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the machine that leads writes these letters, as before. It reads its own promises first and then the copies of those kept elsewhere. A promise it cannot read supplies no day. The time of a reminder stands in the shared record, so a new leader does not write it again.
- **External surfaces.** No page changes. The letters go to sessions of the agent, never to a person.
- **Rollback.** Revert the commit. Each card then writes its own letters again. Reminders already recorded stay valid and need no repair.
- LIVE: on with the installation, where request cards are switched on

### Seen before

- **Searched:** the pass that looks at held cards, the record of reminders, the link between a card and its promises, and the letter program.
- **Found:** every card had a reminder and a last letter of its own. The promises stood on the card, but their days were not read.
- **Used again:** the stored reminder record, the link from card to promise, the program that sends letters and the one that says whether a letter arrived.

### Constitution check

One completed run on 30 December 2026 at 20:55 Pacific, 113 standards, 6 possible points. One led to a more exact text, five are kept:

- **One letter a day can delay a card that falls due just after it (Judgment Within Floors):** kept. The harm was seen: a session was asked again and again in single letters. The letter is a question to the session and holds nothing up. A person's act on the card is taken up at once, outside this limit.
- **Only one hold is lifted at each look (Judgment Within Floors):** kept, this is the behaviour of today and not part of the change. The next look follows shortly after.
- **Reminders without an end (No Unbounded Self-Action):** the text was not exact and now is. There is one reminder, then one last letter, then the hold ends. Only a last letter that never arrives is written again, once a day, and that stops when the session ends.
- **A promise that cannot be read counts as having no day (Verify the State, Not Its Symbol):** kept on purpose. The cost is a letter that comes too early. The other way round, an unreadable promise would let a card rest without an end.
- **The receipt of a last letter is lost at a restart:** kept, and named in this paper. The letter is written again. No hold ends without a receipt.
- **A look after the installation (No Deferrals):** the work is complete and its cases run before the merge. The look at real letters comes in addition, and the text says so now.

### Framework generality

The letters are written by the server and are the same for every program a session runs in.

## Member: The Work page shows when an automatic project check is due

- **Harm:** The summary could show a deadline earlier than the latest inspection. A past deadline could also appear as the next check.
- **Smallest change:** Use the existing inspection-aware calculation for the scheduled check. Label a past deadline as overdue and an exact match as due now.
- **Left out on purpose:** Wake permission, check frequency, restart limits, manual requests and project status stay unchanged.

### Summary of the change

The summary now includes inspections when calculating the check deadline. The page distinguishes future, due and overdue checks.

### Decision-point inventory

When the local timing is known, use the same check calculation as the scheduler. The display gives pause and requested-update wording priority. Otherwise it compares the supplied deadline with the browser clock.

### 1. Over-block

No new hold or approval is introduced. A parked project can still be checked.

### 2. Under-block

An inspection does not authorize a wake. A project waiting for a person can still receive an automatic check.

### 3. Level-of-abstraction fit

Simplest sound route: Use the existing check calculation and format the result in the existing row. No new schedule or stored deadline is needed.

### Framework generality

The same project loop and Work page serve claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The last inspection can come from another computer. The local deadline follows the local scheduler. Clock differences can affect when the browser first labels the check overdue.

### 6. External surfaces

The project summary and the check line of an expanded project on the Work page.

### 6b. Operator-surface quality

The expanded project on the Work page names the automatic check. The update button keeps its existing action.

### 6c. Delight the user

At 14:30 the old row describes 14:00 as the next check. The revised row says the automatic check is overdue. At 650 pixels wide the update button fits on the next line.

Before: upgrades/side-effects/shots/project-check-deadline/before.png
After: upgrades/side-effects/shots/project-check-deadline/after.png

### 7. Multi-machine posture

Each scheduler uses its local project history. A newer inspection from a peer can still appear as the last check. Where the local schedule is unknown, no deadline is invented.

### 8. Rollback cost

Revert the commit. No stored records or settings need repair.

### Conclusion

The check time and wake permission remain separate. On December 29, 2026, a project summary showed a deadline earlier than the inspection it displayed. The page model also described a past deadline as the next check.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change initiates no action. The existing loop retains its limits.

### Evidence pointers

tests/unit/ChiefOfStaffLoop.test.ts, tests/unit/console-project-rows.test.ts, tests/unit/project-momentum-wiring.test.ts. On December 29, 2026, a project summary showed a deadline earlier than the inspection it displayed. The page model also described a past deadline as the next check.

### Seen before

- **Searched:** I compared the summary, project detail, scheduled check planner, action permission and Work display. The scheduler and detail already counted inspections. The summary used the calculation for permission to wake a session.

### Constitution check

One constitution check ran on December 30, 2026 at 21:00 Pacific. It checked 113 standards and raised three possible issues.

- **Verify the State, Not Its Symbol.** The scheduler supplies the absolute deadline. The browser compares it with the device clock when the row renders. A fast clock can label a check overdue before the scheduler reaches that time, and a slow clock can delay that label. The time printed is still the supplied deadline. The label reports elapsed time on the viewing device. It grants no permission, sends no reminder and changes no scheduling decision. An overdue label alone cannot establish that the scheduler missed a run.
- **Live-User-Channel Proof Before Done.** The two pictures use the same invented project at a fixed time. They show the wording at 650 pixels wide. Live verification remains open. After installation, Project Momentum must compare an expanded Work row after a real inspection with the scheduler deadline on the same records, then confirm the next actual check separately. Neither a screenshot nor wake permission proves that a check ran.
- **An Instar Agent Always Serves a Team.** The existing Work routes return project rows only to an owner view, including an authorized dashboard. Other linked people receive an empty project list. Only owner access can request an update through the authorized dashboard or owner phone. Sharing a conversation grants neither privilege. The change adds no recipient, permission or route.

The check preceded two adjustments to existing test expectations. The runtime code and the page are identical to the reviewed version.

### Second-pass review

**Reviewer:** Project Momentum, independent of the implementation, on December 30, 2026.

**Verdict:** PASS on the code. The summary counts inspections toward the scheduled check. The decision to wake a session still uses its own evidence. I exercised the planner and display functions for moving, paused, parked and waiting projects. Only a pause suppressed the scheduled check in those four cases. I reviewed the subsequent change that names the automatic check and the matching test.

Jobs and Projects independently opened before.png and after.png on December 30, 2026 at 20:55 Pacific. At 650 pixels wide the longer line moves the update button to its own line. The text and button remain visible. No approved drawing was supplied. Phone width was not reviewed. The images use an invented project with a fixed clock and show the display only.

The final revision changes two existing test expectations only. The sample deadline has passed. Of 17 timing calculations, 14 call the configuration helper directly. The other three share the same configuration for the displayed status, local check deadline and permission to wake a session. The test names those three separately.

The pictures before.png and after.png were opened by the reviewer from Jobs and Projects again on December 30 at 21:08 Pacific for the final revision. The dashboard and scheduler code were unchanged. The chat outbox and initial project list browser tests cover other interactions. These pictures cover the expanded row, where the deadline appears.

Tier 1. Runtime file: src/core/ChiefOfStaffLoop.ts, dashboard/console/projects-model.js. Test file: tests/unit/ChiefOfStaffLoop.test.ts, tests/unit/console-project-rows.test.ts, tests/unit/project-momentum-wiring.test.ts.

- **Harm removed.** The summary could show a deadline earlier than the latest inspection. A past deadline could also appear as the next check.
- **Smallest change.** Use the existing inspection-aware calculation for the scheduled check. Label a past deadline as overdue and an exact match as due now.
- **Left out on purpose.** Wake permission, check frequency, restart limits, manual requests and project status stay unchanged.
- **Over-block and under-block.** A late check does not block work or grant permission to wake a session. A pause still hides the deadline.
- **Failure.** An unknown deadline stays absent. The browser omits an invalid time and keeps the last valid check visible.
- **Does the server wait?** No external call or timer is added. The summary reads the existing local records in memory.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each scheduler uses its local project history. A newer inspection from a peer can still appear as the last check. Where the local schedule is unknown, no deadline is invented.
- **External surfaces.** The project summary and the check line of an expanded project on the Work page.
- **Rollback.** Revert the commit. No stored records or settings need repair.
- LIVE: Compare the installed Work row with the scheduler after an inspection. Check that the deadline and wake permission remain separate.

### Seen before

- **Searched:** I compared the summary, project detail, scheduled check planner, action permission and Work display. The scheduler and detail already counted inspections. The summary used the calculation for permission to wake a session.

### Constitution check

One constitution check ran on December 30, 2026 at 21:00 Pacific. It checked 113 standards and raised three possible issues.

- **Verify the State, Not Its Symbol.** The scheduler supplies the absolute deadline. The browser compares it with the device clock when the row renders. A fast clock can label a check overdue before the scheduler reaches that time, and a slow clock can delay that label. The time printed is still the supplied deadline. The label reports elapsed time on the viewing device. It grants no permission, sends no reminder and changes no scheduling decision. An overdue label alone cannot establish that the scheduler missed a run.
- **Live-User-Channel Proof Before Done.** The two pictures use the same invented project at a fixed time. They show the wording at 650 pixels wide. Live verification remains open. After installation, Project Momentum must compare an expanded Work row after a real inspection with the scheduler deadline on the same records, then confirm the next actual check separately. Neither a screenshot nor wake permission proves that a check ran.
- **An Instar Agent Always Serves a Team.** The existing Work routes return project rows only to an owner view, including an authorized dashboard. Other linked people receive an empty project list. Only owner access can request an update through the authorized dashboard or owner phone. Sharing a conversation grants neither privilege. The change adds no recipient, permission or route.

The check preceded two adjustments to existing test expectations. The runtime code and the page are identical to the reviewed version.

### Framework generality

The same project loop and Work page serve claude-code, codex-cli and gemini-cli.

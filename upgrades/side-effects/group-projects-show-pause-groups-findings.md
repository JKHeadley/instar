# Side-Effects Review — Group: projects show their pause, their groups and recent findings, and four new guides

**Version / slug:** `group-projects-show-pause-groups-findings`

**Change class:** correction — corrects: observed: paused projects were shown as not checked, the chat list mixed the groups of a project, regular checks skipped ordinary projects on several computers, and four features had no guide — surface: the Work page, the chat list in the browser, the project page and the published documentation

1. **Harm, one per member:** (1) A project that is paused in its own record was shown as not checked as soon as one check could not be read. Nobody could see that it rests on purpose. (2) The grouped chat list showed only the outer group. Opening a project mixed its subgroups, and a project could close although nobody had closed it. (3) On an agent with several computers the regular checks skipped ordinary projects, because another computer might have started to track milestones for them. (4) Readers had to piece together how to connect a phone, follow a project or find out what happened to a promise.
2. **Smallest change:** (1) A recorded pause covered a project that looks quiet or stalled; it now covers a failed check too. One condition in one line. LIVE: on with the installation. (2) Projects start open, each choice to fold is remembered in this browser, and every inner group has its own control with the number of conversations and unread messages. LIVE: on with the installation. (3) The regular check may read the evidence and save a finding when the available records are complete and contain no milestone entry for that project. LIVE: on with the installation. (4) Four guides in the menu, links to them from the quick start, and updated pages for related commands and features. LIVE: when the documentation site is published.
3. **Left out:** (1) A project that moves, waits for a person or was given up by the checks keeps its own words, and the failed checks themselves are not repaired here. (2) Only loaded conversations count, and a chat without a known group is not placed in one. (3) The rules for one computer, for tracked projects and for projects that belong elsewhere. (4) The program, the access rules, the limits of the documentation check and the tests.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A paused project stays shown as paused, also when one of its regular checks fails | group-projects-show-pause-groups-findings.md | upgrades/side-effects/projects-show-pause-groups-findings.eli16.md |
| Projects in Chats start open, each group folds by itself, and the browser remembers your choices | group-projects-show-pause-groups-findings.md | upgrades/side-effects/projects-show-pause-groups-findings.eli16.md |
| The project page shows recent findings, also when one of the computers has been offline | group-projects-show-pause-groups-findings.md | upgrades/side-effects/projects-show-pause-groups-findings.eli16.md |
| New guides explain how to connect a phone, follow projects and promises, and manage restarts of a computer | group-projects-show-pause-groups-findings.md | upgrades/side-effects/projects-show-pause-groups-findings.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one keeps a recorded pause visible, one shows the groups inside a project, one lets the regular check look at ordinary projects on several computers, and one adds four guides, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the recorded pause a revert does. For the chat groups a revert does. For the inspection a revert does. For the guides a revert does.

## Side-effects questions

1. **Over-block:** A paused project whose checks fail no longer shows that failure in its row. A repeated group ends the path. A project can look done on its page and still stay open until an ordinary check credits it. Reading a guide cannot stop any work.
2. **Under-block:** If somebody works on a project again and nobody ends the pause in the record, a failed check now reads as paused. A check that sees it moving still wins. If the browser does not allow storage, a fold lasts for this page only. An incomplete read or an uncertain membership still stops the check. An older installation can have other controls than the guide shows.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The recorded pause gives no permission and closes nothing. Only conversations that the reader can already open are grouped. An inspection may not start a session, send a note, ask a person or close a project. The guides give no access. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The pause comes from the project records that the page reads already. The list and the group of each chat are read already; no new request is made. An inspection has a record of its own that older computers ignore. The guides stand outside the running program.
6. **External surfaces:** The Work page and the list of projects it reads; Projects in the chat list of the browser; The project page; The public documentation: four new pages, the menu and the quick start.
7. **Multi-machine posture:** The page is built on the machine that answers, from the same records as before. A fold belongs to this browser and does not follow the reader to another one. Only the computer that holds the lease inspects; older computers ignore the new record. The guides explain when another computer takes over a job.
8. **Rollback cost:** revert the commit, or one member's files. Such rows say again that they could not be checked. Projects show only their outer group again. Ordinary projects are skipped again on agents with several computers. The four pages and their menu entries go away together.

## Framework generality

The Work page is the same for every engine. The chat list is the same for every engine. The inspection reads project records and works for every engine. The guides say which steps depend on the app, the provider or the system.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The recorded pause, on 28 December 2026: the same failed check with a pause in the record and without one, a project that was moved, and the served list of projects.
- The chat groups, on 28 December 2026: repeated groups, replies and unread numbers, folded questions, closing and opening a project, and a choice that stays. Pictures at phone and computer width.
- The inspection, on 28 December 2026: a pool of five computers with an old report, a tracked project beside an ordinary one, incomplete records, the return to the ordinary check, and no request and no restart from an inspection.
- The guides, on 28 December 2026: the documentation check on the same release before and after, the routes named in the pages against the program, and the pages at phone width.

## 6b. Operator-surface quality

No new element for the recorded pause; the word in the row differs. The chat list gets a control for each inner group. No new element for the inspection; the page gets a recent finding. No page of the program changes for the guides.

## 6c. Delight the user

A project shows whether it rests, what is inside it and what was found last.

The pictures come from a real browser with invented content.

The list as it opens. Phone:

- Before: upgrades/side-effects/shots/nested-chat-groups/before-initial-390.png
- After: upgrades/side-effects/shots/nested-chat-groups/after-initial-390.png

The list as it opens. Computer:

- Before: upgrades/side-effects/shots/nested-chat-groups/before-initial-1280.png
- After: upgrades/side-effects/shots/nested-chat-groups/after-initial-1280.png

A project with its groups. Phone:

- Before: upgrades/side-effects/shots/nested-chat-groups/before-expanded-390.png
- After: upgrades/side-effects/shots/nested-chat-groups/after-expanded-390.png

A project with its groups. Computer:

- Before: upgrades/side-effects/shots/nested-chat-groups/before-expanded-1280.png
- After: upgrades/side-effects/shots/nested-chat-groups/after-expanded-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The recorded pause adds no check and no timer. The first grouped list waits at most 600 milliseconds for two reads that run already. The inspection uses the schedule of the regular check; the same evidence keeps the earlier finding. The guides add no repeat.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The rule that a pause covers a quiet project existed; it left out the failed check. The group path of each chat was there, but only its first part was used. The server could rule out milestone tracking on one computer only, and skipped the check for all others. The features existed without a page of their own.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the recorded pause; one run for the chat groups; one run for the inspection; one run for the guides), every run completed; every point is answered in the member's record: One completed run for the recorded pause, one point, answered in the record of the change, One completed run for the chat groups, three points, all answered in the record of the change, One completed run for the inspection, two points, both answered in the record of the change, One completed run for the guides, one point about access of a team, answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/nested-chat-groups/before-initial-390.png, upgrades/side-effects/shots/nested-chat-groups/after-initial-390.png, upgrades/side-effects/shots/nested-chat-groups/before-initial-1280.png, upgrades/side-effects/shots/nested-chat-groups/after-initial-1280.png, upgrades/side-effects/shots/nested-chat-groups/before-expanded-390.png, upgrades/side-effects/shots/nested-chat-groups/after-expanded-390.png, upgrades/side-effects/shots/nested-chat-groups/before-expanded-1280.png, upgrades/side-effects/shots/nested-chat-groups/after-expanded-1280.png. 

## Member: A failed check does not hide a recorded pause

- **Harm:** A project that is paused in its own record was shown as "Couldn't check" as soon as one check could not be read. The person then does not see that the project rests on purpose.
- **Smallest change:** A recorded pause already covers a project that looks quiet or stalled. It now covers a failed check too. One condition in one line.
- **Left out on purpose:** A project that moves, waits for the person or was given up by the checks keeps its own words.

### Summary of the change

`composeProjects` lets a recorded pause win over the states `stalled`, `quiet` and now `unknown`. The words are the existing ones with the day from the record.

### Decision-point inventory

None by a model.

### 1. Over-block

A paused project whose checks fail no longer shows that failure in its row. Nobody waits for the check of a paused project.

### 2. Under-block

Three limits. A pause that is not in the project's record cannot be shown. If somebody works on a project again and nobody ends the pause in the record, a failed check now reads "Paused since"; before, it read "Couldn't check". A check that sees it moving still wins. The failed checks themselves are not repaired here.

### 3. Level-of-abstraction fit

Simplest sound route: one more state in the condition that is there.

### Framework generality

The page is the same for every framework, and the change reads only the project's record.

### 4. Signal and authority

Code compares a written state with a written record. It judges nothing and gives no permission. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None. The code follows records.

### 5. Interactions

If the project records cannot be read, no pause is known and the row reads as before. A project that moved into another one joins its row when both are paused. That rule reads the shown state, so it now also holds after a failed check. Rows that wait for the person never fold. A paused home whose check failed no longer takes in an earlier project that still moves: both keep their row. A row that now reads paused stands among the paused ones and no longer names the last work. What the last check could not read stays visible as an unconfirmed report.

### 6. External surfaces

The Work page and its route. The fields are the same; only the state of such a row differs.

### 6b. Operator-surface quality

The Work page shows the pause with its day. Nothing new to press.

### 7. Multi-machine posture

The page is built on the machine that answers, from the same records as before.

### 8. Rollback cost

Revert the commit. Such rows say again that they could not be checked. No data changes. LIVE: on with the installation.

### Conclusion

A known pause is shown as a pause. One new case in the existing test file: the same failed check with a recorded pause and without one. One more line in the case for moved projects, and one more look at the served page in the existing end-to-end file.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added.

### Evidence pointers

tests/unit/work-projects-read.test.ts. One new case in the existing test file: the same failed check with a recorded pause and without one. One more line in the case for moved projects, and one more look at the served page in the existing end-to-end file.

### Seen before

- **Searched:** our records, the pull requests and the code of the Work page.\n- **Found:** the rule that a recorded pause covers quiet and stalled projects.\n- **Changed:** that rule has one more case. No second rule.

### Constitution check

One run, one point. It stays as it is, for this reason.

- **A recorded pause is shown even when nobody could look.** The row says what the project's record says, with its day, and claims nothing about activity. A check that sees the project moving still wins, and what the last check could not read stays visible as an unconfirmed report. The limit, that a pause nobody ended is still shown, is named in this paper.

### Second-pass review

**Reviewer:** No Security Stalls

**Concur: PASS.** Read by a non-author on 28 December 2026.

- The side effect is right: a project that nobody checks because it is paused says so, also with "Not checked yet" and "no check has run since". What the last check could not read stays visible as an unconfirmed report.
- Two consequences are right and named in the paper: a paused home with a failed check no longer takes in an earlier project that still moves, and such a row stands among the paused ones without naming the last work.
- One limit is named: when work goes on again and nobody ends the pause in the record, a failed check now reads as paused. A check that sees it moving still wins.
- Three planned cases fail on the old code, no others.

Tier 1. Runtime files: src/server/workProjectsRoutes.ts. Test files: tests/unit/work-projects-read.test.ts.

- **Harm removed.** A project that is paused in its own record was shown as "Couldn't check" as soon as one check could not be read. The person then does not see that the project rests on purpose.
- **Smallest change.** A recorded pause already covers a project that looks quiet or stalled. It now covers a failed check too. One condition in one line.
- **Left out on purpose.** A project that moves, waits for the person or was given up by the checks keeps its own words.
- **Over-block.** A paused project whose checks fail no longer shows that failure in its row. Nobody waits for the check of a paused project.
- **Under-block.** Three limits. A pause that is not in the project's record cannot be shown. If somebody works on a project again and nobody ends the pause in the record, a failed check now reads "Paused since"; before, it read "Couldn't check". A check that sees it moving still wins. The failed checks themselves are not repaired here.
- **Failure.** If the project records cannot be read, no pause is known and the row reads as before.
- **Does the server wait?** No.
- **Layer and authority.** Code compares a written state with a written record. It judges nothing and gives no permission. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page is built on the machine that answers, from the same records as before.
- **External surfaces.** The Work page and its route. The fields are the same; only the state of such a row differs.
- **Rollback.** Revert the commit. Such rows say again that they could not be checked. No data changes.

### Seen before

- **Searched:** our records, the pull requests and the code of the Work page.\n- **Found:** the rule that a recorded pause covers quiet and stalled projects.\n- **Changed:** that rule has one more case. No second rule.

### Constitution check

One run, one point. It stays as it is, for this reason.

- **A recorded pause is shown even when nobody could look.** The row says what the project's record says, with its day, and claims nothing about activity. A check that sees the project moving still wins, and what the last check could not read stays visible as an unconfirmed report. The limit, that a pause nobody ended is still shown, is named in this paper.

### Framework generality

The page is the same for every framework, and the change reads only the project's record.

## Member: Open projects and fold nested chat groups separately

- **Harm:** The grouped chat list showed only the outer group. Opening a project mixed its subgroups together, and a project could close without a choice from the person reading it.
- **Smallest change:** Start projects open, remember each explicit fold in this browser and show each nested group with its own control, conversation count and unread count.
- **Left out on purpose:** Only loaded conversations count. A missing group path cannot establish a subgroup. If the browser blocks storage, a fold lasts for this page only.

### Summary of the change

The grouped chat list showed only the outer group. Opening a project mixed its subgroups together, and a project could close without a choice from the person reading it. Start projects open, remember each explicit fold in this browser and show each nested group with its own control, conversation count and unread count.

### Decision-point inventory

Start projects open, remember each explicit fold in this browser and show each nested group with its own control, conversation count and unread count. The browser uses the existing list and group paths. No device or server receives a new request for a row.

### 1. Over-block

Only loaded conversations count. A missing group path cannot establish a subgroup. If the browser blocks storage, a fold lasts for this page only.

### 2. Under-block

A repeated group ends the path. An unreadable preference leaves the original default in place.

### 3. Level-of-abstraction fit

Simplest sound route: Use existing group paths and the two reads already in progress. Painting temporary links first moved a conversation 255 pixels and put a board link under the same tap. Hold only the first grouped list without saved chats until both reads settle or 600 milliseconds pass.

### Framework generality

The grouped chat list uses the same data for all engines.

### 4. Signal and authority

This groups only conversations already available to the reader. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A question keeps its own link when the project is folded. The whole section can still be folded.

### 6. External surfaces

Projects in the browser chat list. A project with one chat still opens directly as a chat.

### 6b. Operator-surface quality

Projects start open. Folding Beds and Seeds separately leaves the unread count of three with the folded group. Closing and reopening the project preserves the choice. A project with one conversation still opens directly.

### 6c. Delight the user

On a first grouped load without saved chats, the page waits for both lookups to finish or fail, up to 600 milliseconds. With immediate local replies in a browser fixture, the first links appeared 28.7 milliseconds after opening at 390 pixels and 13.1 milliseconds at 1280 pixels. These are single measurements with invented data. With the project reply held back, All showed seven links in 8.2 and 8.3 milliseconds respectively. When both lookups failed, the flat list appeared in 18.3 and 10.8 milliseconds. Beyond the time limit, the page shows the available chats. A late answer can still move them.

Before: upgrades/side-effects/shots/nested-chat-groups/before-initial-390.png

After: upgrades/side-effects/shots/nested-chat-groups/after-initial-390.png

Before: upgrades/side-effects/shots/nested-chat-groups/before-expanded-390.png

After: upgrades/side-effects/shots/nested-chat-groups/after-expanded-390.png

Before: upgrades/side-effects/shots/nested-chat-groups/before-initial-1280.png

After: upgrades/side-effects/shots/nested-chat-groups/after-initial-1280.png

Before: upgrades/side-effects/shots/nested-chat-groups/before-expanded-1280.png

After: upgrades/side-effects/shots/nested-chat-groups/after-expanded-1280.png

### 7. Multi-machine posture

The browser uses the existing list and group paths. No device or server receives a new request for a row.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Stored parents and access checks are unchanged. The model cases cover repeated groups, replies and unread totals. The page cases cover folded questions, opening and closing a project and retaining a nested choice.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Rebuild the visible tree from each refreshed list.

### Evidence pointers

tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts. The model cases cover repeated groups, replies and unread totals. The page cases cover folded questions, opening and closing a project and retaining a nested choice.

### Seen before

- **Searched:** The group path, project matching and list controls.
- **Found:** Only the first group was kept.
- **Reused:** Each chat’s existing group path and the project section control.

### Constitution check

The review checked 113 standards and raised three questions.

**32. Across machines.** Project membership and group paths still come from the shared conversation list. A fold controls the space used in this browser, like the choice of list view. A narrow phone can keep a branch closed while the desktop keeps it open. No chat or parent moves on the server. The choice does not follow the reader to another browser.

**77. First load.** Showing the flat list immediately put the project board link under the former centre of a conversation when the project answer arrived. In a 390-pixel browser with invented chats, that conversation moved 255 pixels. Holding only the first grouped list avoids offering that temporary link. The 600-millisecond ceiling is a tradeoff for slow lookups. After that delay chats are usable and a late reply may still move them. Saved chats, refreshes and All skip this wait.

**116. Simplest robust route.** Reuse the two reads already in progress and the existing page timer. Release the list when both settle, including failures, or at the deadline. No extra fetch or duplicate list is needed. The browser check covered both a delayed answer and a delay longer than the limit.

### Second-pass review

**Reviewer:** Ladder Operations.

**Verdict:** PASS on the code. Another session reviewed the code on 28 December 2026. The builder checked the browser with invented data in the dark theme at default text size.

Projects start open. Folding Beds and Seeds separately leaves the unread count of three with the folded group. Closing and reopening the project preserves the choice. A project with one conversation still opens directly.

On a first grouped load without saved chats, the page waits for both lookups to finish or fail, up to 600 milliseconds. With immediate local replies in a browser fixture, the first links appeared 28.7 milliseconds after opening at 390 pixels and 13.1 milliseconds at 1280 pixels. These are single measurements with invented data. With the project reply held back, All showed seven links in 8.2 and 8.3 milliseconds respectively. When both lookups failed, the flat list appeared in 18.3 and 10.8 milliseconds. Beyond the time limit, the page shows the available chats. A late answer can still move them.

The pictures precede a keyboard focus correction that leaves the layout unchanged. The reviewer checked that correction separately. After Try again, the first chat receives focus only if focus is still on the list itself when grouping finishes. The final run passed all 29 list state cases and all 108 chat page cases.

The builder compared the expanded groups at 1280 pixels in before-expanded-1280.png and after-expanded-1280.png.

The builder compared the expanded groups at 390 pixels in before-expanded-390.png and after-expanded-390.png.

The builder compared the first project view at 1280 pixels in before-initial-1280.png and after-initial-1280.png.

The builder compared the first project view at 390 pixels in before-initial-390.png and after-initial-390.png.

Tier 1. Runtime file: dashboard/console/chats-model.js, dashboard/console/chats.js, dashboard/console/console.css. Test file: tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts.

- **Harm removed.** The grouped chat list showed only the outer group. Opening a project mixed its subgroups together, and a project could close without a choice from the person reading it.
- **Smallest change.** Start projects open, remember each explicit fold in this browser and show each nested group with its own control, conversation count and unread count.
- **Left out on purpose.** Only loaded conversations count. A missing group path cannot establish a subgroup. If the browser blocks storage, a fold lasts for this page only.
- **Over-block and under-block.** Only loaded conversations count. A missing group path cannot establish a subgroup. If the browser blocks storage, a fold lasts for this page only.
- **Failure.** A repeated group ends the path. An unreadable preference leaves the original default in place.
- **Does the server wait?** On a first grouped load without saved chats, the page waits for both lookups to finish or fail, up to 600 milliseconds. With immediate local replies in a browser fixture, the first links appeared 28.7 milliseconds after opening at 390 pixels and 13.1 milliseconds at 1280 pixels. These are single measurements with invented data. With the project reply held back, All showed seven links in 8.2 and 8.3 milliseconds respectively. When both lookups failed, the flat list appeared in 18.3 and 10.8 milliseconds. Beyond the time limit, the page shows the available chats. A late answer can still move them.
- **Layer and authority.** This groups only conversations already available to the reader. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The browser uses the existing list and group paths. No device or server receives a new request for a row.
- **External surfaces.** Projects in the browser chat list. A project with one chat still opens directly as a chat.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: After installation check both phone and desktop widths. Expand a nested group, fold and reopen the project, then verify counts and the question link.

### Seen before

- **Searched:** The group path, project matching and list controls.
- **Found:** Only the first group was kept.
- **Reused:** Each chat’s existing group path and the project section control.

### Constitution check

The review checked 113 standards and raised three questions.

**32. Across machines.** Project membership and group paths still come from the shared conversation list. A fold controls the space used in this browser, like the choice of list view. A narrow phone can keep a branch closed while the desktop keeps it open. No chat or parent moves on the server. The choice does not follow the reader to another browser.

**77. First load.** Showing the flat list immediately put the project board link under the former centre of a conversation when the project answer arrived. In a 390-pixel browser with invented chats, that conversation moved 255 pixels. Holding only the first grouped list avoids offering that temporary link. The 600-millisecond ceiling is a tradeoff for slow lookups. After that delay chats are usable and a late reply may still move them. Saved chats, refreshes and All skip this wait.

**116. Simplest robust route.** Reuse the two reads already in progress and the existing page timer. Release the list when both settle, including failures, or at the deadline. No extra fetch or duplicate list is needed. The browser check covered both a delayed answer and a delay longer than the limit.

### Framework generality

The grouped chat list uses the same data for all engines.

## Member: Ordinary projects get checked again on agents that use several computers

- **Harm:** On an agent with several computers, regular checks skipped ordinary projects when another computer might have enrolled them in milestone tracking.
- **Smallest change:** The regular check can now read the evidence and save a finding when the available records are complete and contain no milestone entry for that project.
- **Left out on purpose:** The existing rules for one computer, enrolled projects and projects owned elsewhere stay in place.

### Summary of the change

The regular check can now read the evidence and save a finding when the available records are complete and contain no milestone entry for that project. An inspection can show a project as done without closing it. Only a later ordinary check can credit that progress.

### Decision-point inventory

- The regular check can now read the evidence and save a finding when the available records are complete and contain no milestone entry for that project.
- An inspection can show a project as done without closing it. Only a later ordinary check can credit that progress.

### 1. Over-block

An inspection can show a project as done without closing it. Only a later ordinary check can credit that progress.

### 2. Under-block

The tests cover a five-computer pool with an old report, a tracked project beside an ordinary one, incomplete records, conflicting enrollment, remote ownership and a single computer. They also check replication, failed reads, the return to ordinary progress accounting, repeat checks and the absence of requests and restarts.

### 3. Level-of-abstraction fit

Simplest sound route: The regular check can now read the evidence and save a finding when the available records are complete and contain no milestone entry for that project.

### Framework generality

The decision uses project records and pool membership. It works across session engines and messaging channels.

### 4. Signal and authority

Only the current lease holder performs the scheduled check. An inspection gives no authority to start a session, send a note, create a request or close the project. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The existing project judge evaluates evidence. Record completeness, membership and authority are enforced independently of that verdict.

### 5. Interactions

The project page shows what the check found and why it took no further action.

### 6. External surfaces

The project page shows what the check found and why it took no further action.

### 7. Multi-machine posture

Older computers ignore the separate inspection record. An older copy may lose a finding during an upgrade. A later check can supply a fresh one.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

Ordinary projects get checked again on agents that use several computers. The tests cover a five-computer pool with an old report, a tracked project beside an ordinary one, incomplete records, conflicting enrollment, remote ownership and a single computer. They also check replication, failed reads, the return to ordinary progress accounting, repeat checks and the absence of requests and restarts.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Only the current lease holder performs the scheduled check. An inspection gives no authority to start a session, send a note, create a request or close the project.

### Evidence pointers

tests/e2e/momentum-absent-machine-rollback.test.ts, tests/integration/chief-of-staff-loop.test.ts, tests/unit/chief-of-staff-momentum-s12.test.ts, tests/unit/project-momentum-wiring.test.ts. The tests cover a five-computer pool with an old report, a tracked project beside an ordinary one, incomplete records, conflicting enrollment, remote ownership and a single computer. They also check replication, failed reads, the return to ordinary progress accounting, repeat checks and the absence of requests and restarts.

### Seen before

The server could confirm the absence of milestone tracking only on a single computer. The loop skipped the check entirely on a larger pool.

### Constitution check

The review checked 113 standards and raised two concerns.

- An older computer retains only the identity of an unfamiliar inspection. Its copy can lack the finding after an update. The original finding remains in the journal on the computer that performed the inspection. A new check can assess current evidence but cannot reconstruct the old finding. Keeping the record separate prevents older readers from treating a possible question as an instruction to contact the owner.
- An inspection cannot establish which computer may credit progress. Its verdict is advisory. A subsequent ordinary check reads the previous ordinary evidence baseline again, including the previous item states and the highest line count. It judges the evidence afresh and can credit previously uncounted progress. A regression test covers the transition with unchanged evidence of growth.

### Second-pass review

**Reviewer:** No Security Stalls

**Verdict:** PASS on the code

Codex Builder One wrote the change. The reviewer found that older machines could drop a flag and treat a finding as a regular check, that an inspection could create a request for the owner, and that a repeat check could hide the previous finding. The second revision separates the record type, shows a possible request as unknown and preserves the last finding. The reviewer confirmed those changes and checked that the inspection keeps the normal rhythm while a later ordinary check judges the evidence again.

The final review confirmed that an unsuccessful read leaves the previous finding visible and retries after thirty minutes. A manual check reports the failure. The next ordinary check uses its own progress baseline. An inspection can show that the work looks done without closing the project.

The reviewer also confirmed that the additional baseline read uses the shared configuration helper, as do all fourteen other calls. The only subsequent change updated the expected count and its comment in the wiring test.

Tier 1. Runtime file: src/commands/server.ts, src/core/ChiefOfStaffLoop.ts, src/core/ChiefOfStaffStore.ts, src/server/projectMomentumRuntime.ts. Test file: tests/e2e/momentum-absent-machine-rollback.test.ts, tests/integration/chief-of-staff-loop.test.ts, tests/unit/chief-of-staff-momentum-s12.test.ts, tests/unit/project-momentum-wiring.test.ts.

- **Harm removed.** On an agent with several computers, regular checks skipped ordinary projects when another computer might have enrolled them in milestone tracking.
- **Smallest change.** The regular check can now read the evidence and save a finding when the available records are complete and contain no milestone entry for that project.
- **Left out on purpose.** The existing rules for one computer, enrolled projects and projects owned elsewhere stay in place.
- **Over-block and under-block.** An inspection can show a project as done without closing it. Only a later ordinary check can credit that progress.
- **Failure.** An incomplete read or uncertain membership still blocks the check. A stale peer report alone allows inspection while actions stay blocked.
- **Does the server wait?** The normal check schedule applies. A repeat with unchanged evidence keeps the previous finding.
- **Layer and authority.** Only the current lease holder performs the scheduled check. An inspection gives no authority to start a session, send a note, create a request or close the project. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Older computers ignore the separate inspection record. An older copy may lose a finding during an upgrade. A later check can supply a fresh one.
- **External surfaces.** The project page shows what the check found and why it took no further action.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

### Seen before

The server could confirm the absence of milestone tracking only on a single computer. The loop skipped the check entirely on a larger pool.

### Constitution check

The review checked 113 standards and raised two concerns.

- An older computer retains only the identity of an unfamiliar inspection. Its copy can lack the finding after an update. The original finding remains in the journal on the computer that performed the inspection. A new check can assess current evidence but cannot reconstruct the old finding. Keeping the record separate prevents older readers from treating a possible question as an instruction to contact the owner.
- An inspection cannot establish which computer may credit progress. Its verdict is advisory. A subsequent ordinary check reads the previous ordinary evidence baseline again, including the previous item states and the highest line count. It judges the evidence afresh and can credit previously uncounted progress. A regression test covers the transition with unchanged evidence of growth.

### Framework generality

The decision uses project records and pool membership. It works across session engines and messaging channels.

## Member: Find help for apps, projects, promises and computer care

- **Harm:** Readers had to piece together how to connect a phone, follow a project or find out what happened to a promise.
- **Smallest change:** Add four guides to the menu, link them from the quick start and update related commands and feature pages.
- **Left out on purpose:** The program, access rules, documentation thresholds and tests stay unchanged.

### Summary of the change

Four new guides explain existing features and the reference pages describe the current commands.

### Decision-point inventory

The new links resolve to pages. The routes match the existing handlers.

### 1. Over-block

There is no new check or refusal.

### 2. Under-block

All existing permissions stay in place.

### 3. Level-of-abstraction fit

Simplest sound route: The missing instructions belonged in the guides and their menu.

### Framework generality

The guides explain which instructions depend on the app, provider or operating system.

### 4. Signal and authority

Reading the guides grants no access. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The site generator and documentation coverage check read these files.

### 6. External surfaces

The Features menu and the quick start lead to the guides.

### 7. Multi-machine posture

The guides distinguish this computer from other paired computers and explain when another computer can take over a job.

### 8. Rollback cost

Revert the guide edits and the four navigation entries together.

### Conclusion

The change explains existing behavior and leaves all settings alone. Compare the documentation coverage on the same release before and after the edits. Check all four pages at phone width in the preview and after publication.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. There is no new automatic action.

### Evidence pointers

tests/unit/scripts/docs-coverage.test.ts and tests/unit/design-screen-registry.test.ts. Compare the documentation coverage on the same release before and after the edits. Check all four pages at phone width in the preview and after publication.

### Seen before

- **Searched:** the pages and menu, command definitions, route handlers and console controls.
- **Who calls it:** readers follow links from the quick start or the Features menu. The site generator builds those links and the coverage check reads the pages.
- **Reused:** the existing documentation site and route reference format.

### Constitution check

One run checked 113 standards on 28 December 2026 and raised one finding about team access. The builder addressed it in the team posture section below.

### Team posture

Anyone can read the published guides. Reading them shares no conversation, project, promise or account record. The instructions describe the controls available to the owner. A team member sees only the work already shared with that person, and reading a guide gives no permission to view another conversation or approve a request. Sharing still requires the existing access settings. There is no change to the default audience.

### Second-pass review

**Reviewer:** Ladder Operations
**Verdict:** PASS as documentation on 28 December 2026.

The reviewer read every added line on 4b939d0a and checked the restart window, battery threshold, promise review defaults and copied file size against the program. The final preview must build successfully. Before landing, the builder will check the four guides and one changed table at phone width and report the preview address.

Tier 1. Runtime file: site/src/content/docs and the four new links in site/astro.config.mjs. Test file: tests/unit/scripts/docs-coverage.test.ts and tests/unit/design-screen-registry.test.ts.

- **Harm removed.** Readers had to piece together how to connect a phone, follow a project or find out what happened to a promise.
- **Smallest change.** Add four guides to the menu, link them from the quick start and update related commands and feature pages.
- **Left out on purpose.** The program, access rules, documentation thresholds and tests stay unchanged.
- **Over-block and under-block.** Reading a guide cannot block a task.
- **Failure.** An older installation may offer different controls.
- **Does the server wait?** The guide is outside the running program.
- **Layer and authority.** Reading the guides grants no access. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The guides distinguish this computer from other paired computers and explain when another computer can take over a job.
- **External surfaces.** The Features menu and the quick start lead to the guides.
- **Rollback.** Revert the guide edits and the four navigation entries together.
- LIVE: on with the installation. Readers see the guides when the documentation site publishes them.

### Seen before

- **Searched:** the pages and menu, command definitions, route handlers and console controls.
- **Who calls it:** readers follow links from the quick start or the Features menu. The site generator builds those links and the coverage check reads the pages.
- **Reused:** the existing documentation site and route reference format.

### Constitution check

One run checked 113 standards on 28 December 2026 and raised one finding about team access. The builder addressed it in the team posture section below.

### Team posture

Anyone can read the published guides. Reading them shares no conversation, project, promise or account record. The instructions describe the controls available to the owner. A team member sees only the work already shared with that person, and reading a guide gives no permission to view another conversation or approve a request. Sharing still requires the existing access settings. There is no change to the default audience.

### Framework generality

The guides explain which instructions depend on the app, provider or operating system.

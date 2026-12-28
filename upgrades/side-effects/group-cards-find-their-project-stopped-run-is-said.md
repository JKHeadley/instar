# Side-Effects Review — Group: cards find their project, a moved project is one row, a stopped run is said

**Version / slug:** `group-cards-find-their-project-stopped-run-is-said`

**Change class:** capability — ladder: not applicable: the lists and the message exist already and the change allows nothing by itself

1. **Harm, one per member:** (1) A new request card stood without a project although its conversation had one, and when one goal of a conversation was closed the whole project vanished from the page, also with another goal still open. Seen on 27 December 2026. (2) A project was carried on under another one. The Work page showed the earlier one as stalled, so the owner read a standstill where work was going on and had the same work in two rows. Seen on 27 December 2026. (3) When long work stopped, the message about it was only written into the notification list and counted as said, so a person could wait for work that had stopped. Seen on 28 December 2026.
2. **Smallest change:** (1) The cards ask the same reader that the Work page uses, and one small function says which goals a closing leaves open. LIVE: on with the installation. (2) A recorded link says that a project is now part of another one, and the page names it in the row of that other project, with the cards of both and the way to the earlier conversation. LIVE: on with the installation, once a link is recorded. (3) The message has the kind interrupted work, as the message about several stops has already. That kind is heard by default and an owner can switch it off. LIVE: on with the installation; where the message is set to a dry run, that setting stays until its owner changes it.
3. **Left out:** (1) No project is made, renamed or closed by it, no old card is rewritten, and apps and approvals still go by the projects the owner confirmed. (2) Nothing is guessed from similar names, and nothing is closed, paused, renamed or deleted. Without the link the row is back. (3) The words, the ten minutes for a restart and the one time per stop stay as they are.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A project stays on the Work page while one of its goals is open | group-cards-find-their-project-stopped-run-is-said.md | upgrades/side-effects/cards-find-their-project-stopped-run-is-said.eli16.md |
| The Work page follows the recorded link between two projects | group-cards-find-their-project-stopped-run-is-said.md | upgrades/side-effects/cards-find-their-project-stopped-run-is-said.eli16.md |
| A stop of long work is said in the conversation and no longer only listed | group-cards-find-their-project-stopped-run-is-said.md | upgrades/side-effects/cards-find-their-project-stopped-run-is-said.eli16.md |

The project of a card and the row of a project that moved change the same list of projects, the second built on the first and tested with it (`docs/specs/work-front-doors.eli16.md`, `docs/specs/work-front-doors.md`, `src/core/workFrontDoorsGraph.ts`, `src/data/awareness/work-projects.md`, `src/server/workProjectsRoutes.ts`, `tests/unit/work-projects-read.test.ts`). The joined run tests all of them together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one gives a request card the project of its conversation, one shows a project that moved as one row, and one says in the conversation that an autonomous run has stopped, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the project of a card a revert does. For the link between two projects a revert does, or taking the link out. For the message about a stop a revert does.

## Side-effects questions

1. **Over-block:** A closing that does not name its goal hides none, and an old finished goal that is edited later can bring a closed project back to the list: one too many, never one too few. An earlier project that waits for the owner keeps its own row until that is settled, and so does one whose new home is paused or not on the list. An owner who read these messages only in the notification list now gets them in the conversation.
2. **Under-block:** A card whose conversation has no project in either list still has none; nothing is guessed from titles. Without a recorded link two projects with the same work stay two rows. If an owner keeps these messages quiet, a stop is only listed, and the log says so.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The list of projects still answers the owner alone. The link between two projects gives no right, and only the owner sees the page. Nothing is decided for a person; the setting of an owner stays above the default. See docs/signal-vs-authority.md.
5. **Interactions:** The project of a card and the row of a project that moved change the same list of projects, the second built on the first and tested with it (`docs/specs/work-front-doors.eli16.md`, `docs/specs/work-front-doors.md`, `src/core/workFrontDoorsGraph.ts`, `src/data/awareness/work-projects.md`, `src/server/workProjectsRoutes.ts`, `tests/unit/work-projects-read.test.ts`). If the records of the projects cannot be read, the card is made without a project, as before. The row of a project that moved uses the list that the cards read since the change before it. The kind of a message is decided on the machine that sends it, and several stops at once are still said in one message.
6. **External surfaces:** The project name on a card and the rows of the Work page; One line under the name of a project on the Work page, the cards of both, and a second way that opens the earlier conversation; A message in the conversation when an autonomous run has stopped.
7. **Multi-machine posture:** Each machine reads its own records of the projects; where another one may hold more, the page says so. The page reads the link from the records of the machine that serves it. Each machine tells only about runs of conversations it serves.
8. **Rollback cost:** revert the commit, or one member's files. The cards look only in the short list again; cards made in the meantime keep their project. The earlier project has its own row again; the recorded link does no harm. The message is only listed again. Nothing on disk has to be repaired.

## Framework generality

The cards read records of the server and do not ask which engine a session runs on. The link between two projects is a record of the server and is the same for every engine. The message is the same on every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The project of a card, joined with main, on 27 and 28 December 2026: without the repair but with the new tests exactly the planned cases fail. With it all 3134 cases that ran in 166 files pass; 13 more are skipped on main too. After it was put on this release the tests that read the same loop ran again: 1110 cases pass, 10 are skipped on main too.
- The row of a project that moved, joined with main, on 27 and 28 December 2026: without the repair but with the new tests exactly the planned cases fail. With it all 2622 cases that ran in 117 files pass; 3 more are skipped on main too. After it was put on this release the tests that read the same loop ran again: 1110 cases pass, 10 are skipped on main too.
- The message about a stop, joined with main, on 28 December 2026: without the repair but with the new tests 36 of 41 cases of the four test files pass and exactly the five planned ones fail. With it all 978 cases of the 82 named files pass, none skipped.

## 6b. Operator-surface quality

The project of a card adds nothing to press. The row of a project that moved carries one more line and one more way; it adds no button. No page changes.

## 6c. Delight the user

A card says where it belongs, and a stop is heard.

The pictures come from a real browser with invented content.

A project that went on inside another one. Phone:

- Before: upgrades/side-effects/shots/a-project-that-moved-is-one-row/before-390.png
- After: upgrades/side-effects/shots/a-project-that-moved-is-one-row/after-390.png

The same. Computer:

- Before: upgrades/side-effects/shots/a-project-that-moved-is-one-row/before-1280.png
- After: upgrades/side-effects/shots/a-project-that-moved-is-one-row/after-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The project of a card starts nothing. The link between two projects starts nothing. No new loop: a message that was only recorded because too many came at once is tried again ten minutes later.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The list for the Work page existed; the cards did not read it. The records of projects existed; none could say that one went on inside another. The message was filed under progress in the background, which is quiet by default.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the project of a card; one run for the row of a project that moved; one run for the message about a stop), every run completed; every point is answered in the member's record: One completed run for the project of a card, three points, all answered in the record of the change, One completed run for the row of a project that moved, four points, all answered in the record of the change, One completed run for the message about a stop, five points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/a-project-that-moved-is-one-row/before-390.png, upgrades/side-effects/shots/a-project-that-moved-is-one-row/after-390.png, upgrades/side-effects/shots/a-project-that-moved-is-one-row/before-1280.png, upgrades/side-effects/shots/a-project-that-moved-is-one-row/after-1280.png. Before, "Tide tables" stands there as stalled beside the moving "Harbour map". After, one row "Harbour map" says "Tide tables is now part of this project", counts two cards and has both ways into the conversations. The names are invented. Nothing is cut off or overlaps, on the phone and on the computer.

## Member: A request card finds its project by the conversation

- **Harm:** Two lists of projects lived side by side. The Work page joins a card to its project by the conversation, in both places where projects are kept. A new request card looked only in the short list of projects that are checked, so it stood without a project although its conversation had one. And when one goal of a conversation was closed, the whole project vanished from the page, also with another goal still open.
- **Smallest change:** The cards ask the same reader the Work page uses. One small function says which goals a closing leaves open, and all places use it. No setting, no route, no second list.
- **Left out on purpose:** No project is made, renamed or closed by this, no old card is rewritten, and what the owner confirmed stays the only ground for apps and approvals.

### Summary of the change

`openAfterClosing` says for every record of the registry whether it is still open after the recorded closings. The Work page, the chat tree and the cards use it. The server gives the cards the same reader of the registry as the page. The names on cards are still read at most every 30 seconds.

### Decision-point inventory

None by a model.

### 1. Over-block

With several open goals in one conversation, a closing that does not name its goal hides none of them. The row then stays although the owner may have meant all. An edit of an old finished goal after the closing can also bring a closed row back, because a record has no separate time for its end. Both show a project too many and never hide an open one.

### 2. Under-block

A card whose conversation has no project in either list still has none. Nothing is guessed from titles.

### 3. Level-of-abstraction fit

Simplest sound route: the reader exists; the second list falls away.

### Framework generality

The page and the cards read records of the server. They do not ask which program a session runs on.

### 4. Signal and authority

Code joins records by their conversation. It decides no meaning, holds nothing back and gives no permission. Apps and approvals still go by the projects the owner confirmed. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None. The code follows records.

### 5. Interactions

If the records cannot be read, the card is made without a project and shows no name, as before. The page says what it could not check. The change that lets a request choose its project from the real list, and the one that closes a request by an opened proof, touch neighbouring lines; the join was checked. The cards of an app still need a confirmed project.

### 6. External surfaces

The project name on a card and the rows of the Work page. The list answers the owner alone; a card tells others no more about its project than before.

### 6b. Operator-surface quality

Nothing new to press. The row of a project stays where it wrongly disappeared, and a card names its project.

### 7. Multi-machine posture

Each machine reads its own records, as before. Where another machine may hold more, the page says so.

### 8. Rollback cost

Revert the commit. No stored data is changed; cards made meanwhile keep their project. LIVE: on with the installation.

### Conclusion

One question, one answer: the page and the cards now read the same list. New assertions in three existing test files and one existing end to end case. They cover: a goal under another active one is no second project; closing one of several goals leaves the row, closing the last takes it away; a goal finished before the closing does not count and one finished at the closing does; and through the real server a new card stands under the project of its conversation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added.

### Evidence pointers

tests/unit/cos-owner-word.test.ts, tests/unit/work-front-doors-graph.test.ts, tests/unit/work-projects-read.test.ts, tests/e2e/agent-work-cards-alive.test.ts. New assertions in three existing test files and one existing end to end case. They cover: a goal under another active one is no second project; closing one of several goals leaves the row, closing the last takes it away; a goal finished before the closing does not count and one finished at the closing does; and through the real server a new card stands under the project of its conversation.

### Seen before

- **Searched:** our records, the pull requests and the code of the Work page, the cards and the closings.
- **Found:** the reader of the Work page, which already joins both lists, and the times of the closings.
- **Changed:** the cards use that reader; the rule for closings moved into one function that three places share.

### Constitution check

One run, three points. All stay as they are, for these reasons.

- **The names on cards are read at most every 30 seconds.** That is the interval the board already had. This change only adds a second source to the same reading. A name that is half a minute old harms nobody, and the board is asked far more often than names change.
- **The time of the last edit stands for the time a goal ended.** True: a project record has no separate time for its end. An edit of an old finished goal after the closing can therefore bring a closed project back to the list. The error goes to the harmless side: one project too many, which the owner sees and can close, never an open one hidden.
- **Each machine reads its own project records.** As before. The page names another machine whose records it could not check. Carrying these records between machines is a change of its own.

### Second-pass review

**Reviewer:** Ladder Operations

**Concur: PASS.** Read by a non-author on 27 December 2026.

- The first reading found that a goal finished long before the closing still counted as open, so a closed project would have come back. It no longer counts, and a case holds it.
- The closing is written before the registry marks the goal as completed, so the goal that the closing ends keeps counting.
- Known edge: an edit of an old finished goal after the closing can bring the row back.

Tier 1. Runtime files: src/core/ChiefOfStaffLoop.ts, src/core/workFrontDoorsGraph.ts, src/data/awareness/work-projects.md, src/server/AgentServer.ts, src/server/routes.ts, src/server/workProjectsRoutes.ts. Test files: tests/unit/cos-owner-word.test.ts, tests/unit/work-front-doors-graph.test.ts, tests/unit/work-projects-read.test.ts, tests/e2e/agent-work-cards-alive.test.ts.

- **Harm removed.** Two lists of projects lived side by side. The Work page joins a card to its project by the conversation, in both places where projects are kept. A new request card looked only in the short list of projects that are checked, so it stood without a project although its conversation had one. And when one goal of a conversation was closed, the whole project vanished from the page, also with another goal still open.
- **Smallest change.** The cards ask the same reader the Work page uses. One small function says which goals a closing leaves open, and all places use it. No setting, no route, no second list.
- **Left out on purpose.** No project is made, renamed or closed by this, no old card is rewritten, and what the owner confirmed stays the only ground for apps and approvals.
- **Over-block.** With several open goals in one conversation, a closing that does not name its goal hides none of them. The row then stays although the owner may have meant all. An edit of an old finished goal after the closing can also bring a closed row back, because a record has no separate time for its end. Both show a project too many and never hide an open one.
- **Under-block.** A card whose conversation has no project in either list still has none. Nothing is guessed from titles.
- **Failure.** If the records cannot be read, the card is made without a project and shows no name, as before. The page says what it could not check.
- **Does the server wait?** No new wait. The names on cards are read at most every 30 seconds, as before.
- **Layer and authority.** Code joins records by their conversation. It decides no meaning, holds nothing back and gives no permission. Apps and approvals still go by the projects the owner confirmed. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads its own records, as before. Where another machine may hold more, the page says so.
- **External surfaces.** The project name on a card and the rows of the Work page. The list answers the owner alone; a card tells others no more about its project than before.
- **Rollback.** Revert the commit. No stored data is changed; cards made meanwhile keep their project.

### Seen before

- **Searched:** our records, the pull requests and the code of the Work page, the cards and the closings.
- **Found:** the reader of the Work page, which already joins both lists, and the times of the closings.
- **Changed:** the cards use that reader; the rule for closings moved into one function that three places share.

### Constitution check

One run, three points. All stay as they are, for these reasons.

- **The names on cards are read at most every 30 seconds.** That is the interval the board already had. This change only adds a second source to the same reading. A name that is half a minute old harms nobody, and the board is asked far more often than names change.
- **The time of the last edit stands for the time a goal ended.** True: a project record has no separate time for its end. An edit of an old finished goal after the closing can therefore bring a closed project back to the list. The error goes to the harmless side: one project too many, which the owner sees and can close, never an open one hidden.
- **Each machine reads its own project records.** As before. The page names another machine whose records it could not check. Carrying these records between machines is a change of its own.

### Framework generality

The page and the cards read records of the server. They do not ask which program a session runs on.

## Member: A project that went on inside another one is one row

- **Harm:** A project was carried on under another one. The Work page did not know that and showed the earlier one as stalled, so the owner read a standstill where work was going on, and had the same work in two rows.
- **Smallest change:** A recorded link in the projects registry says that a project is now part of another one. The page then names it in the row of the other project, with its cards and the way to the earlier conversation. No new route, no setting, no new kind of record.
- **Left out on purpose:** No guess from similar names, no closing, pausing or renaming, and nothing is deleted. Taking the link out brings the row back.

### Summary of the change

`continuedTopics` reads the links of the open records and answers which conversation goes on under which project. The composer of the page puts the earlier row's cards and name into the row of that project. The page shows one line under the name and one more way at the end of the row.

### Decision-point inventory

None by a model.

### 1. Over-block

An earlier project leaves its own row only when the project it names is on the list. It stays while it or one of its cards waits on the person, while only the other project is paused, and while its topic has another open project. So now and then two rows stay where one would do.

### 2. Under-block

A move that nobody recorded is not seen; the earlier project then reads as before. A chain of moves is not followed: where the named project itself goes on elsewhere, the row stays.

### 3. Level-of-abstraction fit

Simplest sound route: the link field exists, the row exists, and the composer of the page is the one place that sees both rows.

### Framework generality

The page reads records of the server. It does not ask which program a session runs on.

### 4. Signal and authority

Code follows a link that was recorded on purpose. It never judges whether two projects are the same, and it decides nothing beyond which row shows the cards. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

None. The code follows records.

### 5. Interactions

A link that names nothing, itself, or two projects at once is ignored, and the row stays. If the registry cannot be read, the page says so, as before. It stands on the change that joins cards and page to one list. A message of the owner in the earlier conversation stays in the inbox as before, and an open card keeps its chat in sight. The limit of cards per row holds; what is beyond it is counted.

### 6. External surfaces

The Work page. The list answers the owner alone, for both conversations; other people get an empty list and no hint of either project.

### 6b. Operator-surface quality

One more line under a project name and one more way in the opened row. Both use words and forms the page already has.

### 6c. Delight the user

A person sees at once that nothing stands still, and finds the earlier conversation where they look for the project.

1. Clear visual hierarchy: the name of the project comes first, the project that is now part of it stands under it in quieter type.
2. One obvious next action: "Open the project conversation" comes first, "Open the earlier conversation" after it.
3. Calm spacing and type: the same type and distances as the other lines of the row.
4. No internal ids or raw formatting: names and words only.
5. Polish matched across surfaces: phone and computer show the same row. The apps show this page.

The pictures show made-up projects.

The opened rows. Phone

- Before: upgrades/side-effects/shots/a-project-that-moved-is-one-row/before-390.png

![Before: The opened rows. Phone](shots/a-project-that-moved-is-one-row/before-390.png)

- After: upgrades/side-effects/shots/a-project-that-moved-is-one-row/after-390.png

![After: The opened rows. Phone](shots/a-project-that-moved-is-one-row/after-390.png)

The opened rows. Computer

- Before: upgrades/side-effects/shots/a-project-that-moved-is-one-row/before-1280.png

![Before: The opened rows. Computer](shots/a-project-that-moved-is-one-row/before-1280.png)

- After: upgrades/side-effects/shots/a-project-that-moved-is-one-row/after-1280.png

![After: The opened rows. Computer](shots/a-project-that-moved-is-one-row/after-1280.png)

### 7. Multi-machine posture

The registry is this machine's own, as before. Where another machine may hold more, the page says so.

### 8. Rollback cost

Revert the commit. No stored data is changed; the link stays unread and both rows are back. LIVE: on with the installation.

### Conclusion

The page no longer calls something stalled that goes on elsewhere, and nothing that needs the person can hide in it. One new case in the existing test file of the page and one existing end to end case. They cover: one row with the cards of both and the earlier name; the row stays while the project or a card waits on the person, while only the other one is paused, and where the named project is not listed; both paused are one row; and the real server answers the owner with it and other people with an empty list.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added.

### Evidence pointers

tests/unit/work-projects-read.test.ts, tests/e2e/work-projects-alive.test.ts. One new case in the existing test file of the page and one existing end to end case. They cover: one row with the cards of both and the earlier name; the row stays while the project or a card waits on the person, while only the other one is paused, and where the named project is not listed; both paused are one row; and the real server answers the owner with it and other people with an empty list.

### Seen before

- **Searched:** our records, the pull requests and the code of the Work page and the projects registry.
- **Found:** the registry already keeps links on a record, and the page already joins cards by conversation.
- **Changed:** both are used as they are. Only one form of link gets a meaning.

### Constitution check

One run, four points. All stay as they are, for these reasons.

- **A chain of moves is not followed.** On purpose. With a chain the row stays, so nothing is hidden. No such chain has been seen; whoever records the second move can point the first one at the last project.
- **The limit of cards per row also holds for two projects together.** It is the limit every row has. What lies beyond it is counted in the row, as before, and every card stays on the board and in its conversation.
- **Each machine reads its own registry.** As before. The page names another machine whose records it could not check.
- **Only the owner gets the list.** That is the rule of this page today. This change keeps it, so that nobody learns through a merged row of a conversation they may not see. Opening the page to other people is a decision of its own.

### Second-pass review

**Reviewer:** Ladder Operations

**Concur: PASS.** Read by a non-author on 27 December 2026.

- The first reading found that a moving project could vanish among the paused ones when only the project it had moved to was paused. Both rows stay then, and a case holds it.
- Only a recorded link counts, and the list still answers the owner alone.
- The pictures were opened by the same reader on 28 December 2026: before-390.png, after-390.png, before-1280.png and after-1280.png. Phone: "Before, Tide tables and Harbour map stand as two projects, the first stalled; after, only Harbour map stands, with 'Tide tables is now part of this project' quietly under its name, both cards, 'Open the project conversation' first and 'Open the earlier conversation' under it; nothing is cut off." Computer: "The same two rows become the same one row, in the same order and with the same words; the state 'Moving' stands at the right as before."

Tier 1. Runtime files: src/core/workFrontDoorsGraph.ts, src/server/workProjectsRoutes.ts, src/data/awareness/work-projects.md, dashboard/console/projects-model.js, dashboard/console/projects.js. Test files: tests/unit/work-projects-read.test.ts, tests/e2e/work-projects-alive.test.ts.

- **Harm removed.** A project was carried on under another one. The Work page did not know that and showed the earlier one as stalled, so the owner read a standstill where work was going on, and had the same work in two rows.
- **Smallest change.** A recorded link in the projects registry says that a project is now part of another one. The page then names it in the row of the other project, with its cards and the way to the earlier conversation. No new route, no setting, no new kind of record.
- **Left out on purpose.** No guess from similar names, no closing, pausing or renaming, and nothing is deleted. Taking the link out brings the row back.
- **Over-block.** An earlier project leaves its own row only when the project it names is on the list. It stays while it or one of its cards waits on the person, while only the other project is paused, and while its topic has another open project. So now and then two rows stay where one would do.
- **Under-block.** A move that nobody recorded is not seen; the earlier project then reads as before. A chain of moves is not followed: where the named project itself goes on elsewhere, the row stays.
- **Failure.** A link that names nothing, itself, or two projects at once is ignored, and the row stays. If the registry cannot be read, the page says so, as before.
- **Does the server wait?** No. The page already reads these records; the links lie on them.
- **Layer and authority.** Code follows a link that was recorded on purpose. It never judges whether two projects are the same, and it decides nothing beyond which row shows the cards. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The registry is this machine's own, as before. Where another machine may hold more, the page says so.
- **External surfaces.** The Work page. The list answers the owner alone, for both conversations; other people get an empty list and no hint of either project.
- **Rollback.** Revert the commit. No stored data is changed; the link stays unread and both rows are back.

### Seen before

- **Searched:** our records, the pull requests and the code of the Work page and the projects registry.
- **Found:** the registry already keeps links on a record, and the page already joins cards by conversation.
- **Changed:** both are used as they are. Only one form of link gets a meaning.

### Constitution check

One run, four points. All stay as they are, for these reasons.

- **A chain of moves is not followed.** On purpose. With a chain the row stays, so nothing is hidden. No such chain has been seen; whoever records the second move can point the first one at the last project.
- **The limit of cards per row also holds for two projects together.** It is the limit every row has. What lies beyond it is counted in the row, as before, and every card stays on the board and in its conversation.
- **Each machine reads its own registry.** As before. The page names another machine whose records it could not check.
- **Only the owner gets the list.** That is the rule of this page today. This change keeps it, so that nobody learns through a merged row of a conversation they may not see. Opening the page to other people is a decision of its own.

### Framework generality

The page reads records of the server. It does not ask which program a session runs on.

## Member: The message that an autonomous run has stopped is really heard

- **Harm:** When the session of an autonomous run ends by itself, the watch over the runs says so once. Its message was filed under background progress. That kind is quiet by default: the server writes it into the notification list, answers that all is well, and nothing reaches the conversation. The watch counted it as said and did not try again. So a person could wait for work that had stopped and not know it. Only when several runs stopped together did the message go out, because that one goes another way.
- **Smallest change:** The message now has the kind interrupted work, as the message about several stops and the message about an ended session have already. That kind is heard by default, and an owner can switch it off. A run whose own time is over is no longer looked at here, also when a move of its conversation was left unfinished: no work of it was stopped. If an owner keeps these messages quiet, the log says so and does not call them said. If one was only recorded because too many came at once, it is told ten minutes later.
- **Left out on purpose:** The words, the ten minutes a restart gets, the one time per stop and the one message for several stops stay as they are. The setting that turns the message off or into a dry run stays too.

### Summary of the change

A stopped run is told where the person looks, once.

### Decision-point inventory

Which kind has the message? The kind of what it says: work was interrupted. Has it been said? Only if the server sent it on and did not merely record it; a failed send is tried again.

### 1. Over-block

A run without a fixed time is told as before. A run whose time is over is left out; its end is told by the run itself.

### 2. Under-block

A person who switched off interrupted work hears nothing about a stop. That is their choice, and the list still shows it.

### 3. Level-of-abstraction fit

Simplest sound route: The kind belongs into the one table that gives every automatic sender its kind.

### Framework generality

This sender sends nothing but the message about a stop; the regular lines about progress were removed earlier. So its kind can be given to the sender as a whole.

### 4. Signal and authority

Nothing is decided for a person. An owner's own setting stays above the default. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The message about an ended session and the one about several stops have this kind already, so the owner has one switch for all three.

### 6. External surfaces

No page is changed. A message that was only listed now appears in the conversation.

### 7. Multi-machine posture

Each machine tells only about runs of conversations it serves. The kind of a message is decided on the machine that sends it.

### 8. Rollback cost

Reverting makes the message quiet again. Nothing on disk has to be repaired.

### Conclusion

One line puts the message where it belongs, and the test ends in the conversation. To be looked at after the installation: one real stop of a test agent, seen in its test conversation; then over seven days every stop in the log against the message in its conversation.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No leftover: the former kind stays in the list of kinds, because older entries in the notification list carry it.

### Evidence pointers

tests/unit/notification-disk-push-default.test.ts, tests/unit/AutonomousProgressHeartbeat.test.ts, tests/e2e/autonomous-heartbeat-alive.test.ts, tests/e2e/telegram-origin-production-boot.test.ts. To be looked at after the installation: one real stop of a test agent, seen in its test conversation; then over seven days every stop in the log against the message in its conversation.

### Seen before

- **Searched:** every way in which a stopped run is told, and the rule that decides which automatic messages are heard.
- **Who calls it:** the watch over autonomous runs, once a minute on the machine that serves the conversation.
- **Reused:** the existing kind for interrupted work and its reviewed list. No new kind, no new setting.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named five points; all are answered here.

- **Work stops on its exit test.** Kept. This change ends no run and does not touch the exit test. It only leaves out the message "stopped before it was finished" for a run whose agreed time is over. That end has its own message, which the run itself sends.
- **Ten minutes for a restart.** Kept as it is today. The watch first asks the part that restarts sessions; while that one is still trying, it waits up to forty minutes, and otherwise ten. The number is not changed here.
- **Ten minutes after too many messages.** Kept. The limit for loud messages counts over ten minutes. A try before that would mostly be refused again and would enter the list each time. Several stops at once are said in one message and do not meet this limit.
- **The state, not its symbol.** Right as a wording and changed. A message counts as said only when the server has sent it on and has not merely recorded it. A failed send takes the mark back and is tried again. A test goes to the message number that comes back from the chat.
- **No deferrals.** Kept. The way to the chat is in the tests, over the real reply route. The look after the installation repeats it with one real stop of a test agent; until it has succeeded the message stays in the dry run where it is set so. It has an owner and a day outside this record.

### Second-pass review

**Reviewer:** Operations, a session that did not write the change, read the whole source, the reviewed list and the tests on 28 December 2026, and then the difference after the repair.

**Verdict:** CODE PASS on 28 December 2026 on head 964dc75aa6c13ec13d1929043f562b1ddfcef720.

1. An answer that is cut off after the message had gone out, as on a restart, would have made the same stop heard twice. A missing answer now counts as sent.
2. This sender says nothing but that a run stopped, so its kind may belong to the sender. Checked at every place it sends.
3. A message that is only recorded because the owner switched the kind off is not tried again at every look; the log names the owner's choice. Checked.
4. Only a few such messages may go out in ten minutes. One that found no room was called the owner's choice and never told. It is now told ten minutes later, and only an owner's choice settles it.

Tier 1. Runtime file: docs/notification-default-posture-baseline.json, src/commands/server.ts, src/messaging/notificationCategories.ts, src/monitoring/AutonomousProgressHeartbeat.ts. Test file: tests/unit/notification-disk-push-default.test.ts, tests/unit/AutonomousProgressHeartbeat.test.ts, tests/e2e/autonomous-heartbeat-alive.test.ts, tests/e2e/telegram-origin-production-boot.test.ts.

- **Harm removed.** When the session of an autonomous run ends by itself, the watch over the runs says so once. Its message was filed under background progress. That kind is quiet by default: the server writes it into the notification list, answers that all is well, and nothing reaches the conversation. The watch counted it as said and did not try again. So a person could wait for work that had stopped and not know it. Only when several runs stopped together did the message go out, because that one goes another way.
- **Smallest change.** The message now has the kind interrupted work, as the message about several stops and the message about an ended session have already. That kind is heard by default, and an owner can switch it off. A run whose own time is over is no longer looked at here, also when a move of its conversation was left unfinished: no work of it was stopped. If an owner keeps these messages quiet, the log says so and does not call them said. If one was only recorded because too many came at once, it is told ten minutes later.
- **Left out on purpose.** The words, the ten minutes a restart gets, the one time per stop and the one message for several stops stay as they are. The setting that turns the message off or into a dry run stays too.
- **Over-block and under-block.** An owner who had read these messages only in the notification list now gets them in the conversation. That is what the message is for.
- **Failure.** If sending fails, the watch takes its mark back and tries again at the next look, as before. If the message was only recorded because too many came at once, it tries again ten minutes later.
- **Does the server wait?** No.
- **Layer and authority.** Nothing is decided for a person. An owner's own setting stays above the default. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine tells only about runs of conversations it serves. The kind of a message is decided on the machine that sends it.
- **External surfaces.** No page is changed. A message that was only listed now appears in the conversation.
- **Rollback.** Reverting makes the message quiet again. Nothing on disk has to be repaired.
- LIVE: on with the installation; where the message is set to a dry run, that setting stays until its owner changes it

### Seen before

- **Searched:** every way in which a stopped run is told, and the rule that decides which automatic messages are heard.
- **Who calls it:** the watch over autonomous runs, once a minute on the machine that serves the conversation.
- **Reused:** the existing kind for interrupted work and its reviewed list. No new kind, no new setting.

### Constitution check

The check was run on this record on 28 December 2026, against 113 standards. The run named five points; all are answered here.

- **Work stops on its exit test.** Kept. This change ends no run and does not touch the exit test. It only leaves out the message "stopped before it was finished" for a run whose agreed time is over. That end has its own message, which the run itself sends.
- **Ten minutes for a restart.** Kept as it is today. The watch first asks the part that restarts sessions; while that one is still trying, it waits up to forty minutes, and otherwise ten. The number is not changed here.
- **Ten minutes after too many messages.** Kept. The limit for loud messages counts over ten minutes. A try before that would mostly be refused again and would enter the list each time. Several stops at once are said in one message and do not meet this limit.
- **The state, not its symbol.** Right as a wording and changed. A message counts as said only when the server has sent it on and has not merely recorded it. A failed send takes the mark back and is tried again. A test goes to the message number that comes back from the chat.
- **No deferrals.** Kept. The way to the chat is in the tests, over the real reply route. The look after the installation repeats it with one real stop of a test agent; until it has succeeded the message stays in the dry run where it is set so. It has an owner and a day outside this record.

### Framework generality

This sender sends nothing but the message about a stop; the regular lines about progress were removed earlier. So its kind can be given to the sender as a whole.

# Side-Effects Review — Group: chats listed at once and kept in groups, and three tests with their own clock

**Version / slug:** `group-chats-listed-at-once-and-kept-in-groups`

**Change class:** capability — ladder: not applicable: every group and every placing can be taken back, no chat is moved by a group and the place the owner chose always wins, and the other two are a repair and a change of tests

1. **Harm, one per member:** (1) The list and the tree of Conversations were refused as long as the record shared by all machines was not ready. That record opens only when every machine that signed it answers. The project list on the same machine held the chats and their projects the whole time. (2) Conversations that belong together but are no project could not be shown together. Each stood alone in the list. The owner reported this in November 2026. (3) When a project ends and stays together as a group, the agent could not add a new chat to it. The placing accepted only a project and refused every other place. Found by reading on 29 December 2026. (4) A test with a fixed date ran out and every full test run failed until its repair had landed. A measurement with the test clock 60 days ahead found three more test files of the same kind: they would turn red on 31 January, about 2 February and on 28 February 2027.
2. **Smallest change:** (1) While the shared record is not ready, the list and the tree are answered from the project list, in the same shape as before. One new setting, off unless it is set, lets the shared record rest on a machine that holds none of it. LIVE: the answer from the project list with the installation; the new setting stays off. (2) One new kind of record in the store of the project list: a title with either a list of chats, or one chat that stands for itself and everything under it. The existing readers show it as a group. LIVE: with the installation; the owner sees it with the first group the agent makes. (3) One condition: the chat a group is made of, and the chats under it, count as a place like those of a project. LIVE: with the installation; the first use is the first new chat the agent places under a group. (4) Each of the three gives the store it tests its own clock, or works out its date from today. No case less, no check weaker, no time limit changed.
3. **Left out:** (1) No code of the shared record is removed. Where the corrections of the owner are switched off, the project list does not answer, so a resting machine then gives no list at all. While the record is not ready, the history of a chat on the Conversations page stays unavailable, as before. (2) The owner cannot yet move a chat into such a group with a tap, turn a group into a project, or get groups suggested. App chats of a group appear on another machine only when that machine lists them itself. While the shared record is ready and answers itself, these groups are not shown. (3) A group that lists its chats takes no chat this way, because it has no chat to stand under. The owner cannot yet choose a group when moving a chat with a tap. App chats of a group appear on another machine only when that machine lists them itself. (4) The product code, which keeps readings for 90 days and finished repairs for 180 days on purpose. A rule against fixed dates in tests: most of them are harmless.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Conversations lists the chats without waiting for every machine | group-chats-listed-at-once-and-kept-in-groups.md | upgrades/side-effects/chats-listed-at-once-and-kept-in-groups.eli16.md |
| Chats that belong together stand in a group without being a project | group-chats-listed-at-once-and-kept-in-groups.md | upgrades/side-effects/chats-listed-at-once-and-kept-in-groups.eli16.md |
| A new chat can be placed under a group | group-chats-listed-at-once-and-kept-in-groups.md | upgrades/side-effects/chats-listed-at-once-and-kept-in-groups.eli16.md |
| Three tests bring their own clock | group-chats-listed-at-once-and-kept-in-groups.md | upgrades/side-effects/chats-listed-at-once-and-kept-in-groups.eli16.md |

`ChatPlacements.ts` gets the new record of S2466 and the condition of S2471. `chat-placements.md` tells the agent about both. `AgentServer.ts` gets one connection for S2465 and one for S2466. `chatMovePlaces.ts` lists the places for S2465 and the groups of S2466. `conversation-graph-surface-alive.test.ts` gets cases of S2465 and S2466. `chat-move-places.test.ts` gets cases of S2465 and S2466. `chat-placements.test.ts` gets cases of S2466 and S2471. S2466 stands on S2465 and S2471 on S2466; S2519 changes three other test files only. The joined run tests them together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** three stand on each other and are about finding chats that belong together; the fourth changes three tests only, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** S2466 is shown by the readers of S2465, and S2471 places chats under the groups of S2466.
- **Which setting removes it?** The setting that lets the shared record rest is off unless it is set; for the list a revert does. For the groups the agent takes a group back, or a revert does. For the placing the agent takes a batch back, or a revert does. For the three tests a revert does.

## Side-effects questions

1. **Over-block:** The list refuses less than before. A group with a chat that already has another place is refused as a whole, and each such chat is named. A group that only lists its chats is refused as a place, and the reason is named. The three tests refuse nothing.
2. **Under-block:** While the shared record is not ready, own groups are not shown; the page says so. A group of which fewer than two chats can be seen on a machine is not shown there. With the corrections of the owner switched off, the project list does not answer and shows no group. A fixed date in another test that a later day makes old is not found by this change.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The same readers get the list as before. The agent can make a group and take it back; who may see a chat is asked for each chat as before. The agent may place under a group it can see; the place the owner chose always wins. A test clock decides nothing. See docs/signal-vs-authority.md.
5. **Interactions:** S2466 is shown by the readers of S2465, and S2471 places chats under the groups of S2466. A group that is made while the shared record rests is saved and appears when the record is ready. It stands on the change for the list and is shown by the same readers; the place the owner chose always wins over a group. It stands on the change for the groups and uses the same record. The three files share nothing with the program or with each other.
6. **External surfaces:** The Conversations page and the tree of chats in the apps; Named groups in the list and the tree of Conversations, and two addresses for the agent; A new chat can stand under a group from its beginning; None for the three tests.
7. **Multi-machine posture:** Each machine answers from its own project list while the shared record is not ready; a machine that rests still takes the signed start of the record from a leading machine. The record travels with the project list; a machine that lists fewer than two chats of a group does not show it. The placement travels with the project list; an older machine is named in the answer and reads it after its update. Test files; nothing is shared between computers.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the list is refused again while the shared record is not ready; groups that were saved stay. After a revert the groups are not shown, their records stay unread, and no chat has moved. After a revert chats placed under a group stay under the same chat, and each batch can still be taken back. After a revert the three tests run out on their days again.

## Framework generality

The list reads chats and projects, whichever agent program answers in them. A group holds chats, whichever agent program answers in them. A chat is placed the same way, whichever agent program answers in it. The three tests are about stores that every agent program shares.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change and joined with the main line exactly eight of the 35 cases of the four test files fail; five fail on their assertion and three because what they read is new. With it all 487 cases of the 47 named files pass on a Mac, none skipped.
- Without the change and joined with the main line exactly seven of the 29 cases of the three test files fail; one fails on its assertion and six because what they call is new. With it all 1491 cases of the 120 named files pass on Linux and a Mac, none skipped.
- Without the change and joined with the main line exactly two of the 29 cases of the three test files fail, both on their assertion. With it all 469 cases of the 44 named files pass on a Mac, none skipped.
- With the test clock 60 days ahead six cases in these three files failed before the change, and none fails after it. With the date of today all 19 cases pass on a Mac and on Linux.

## 6b. Operator-surface quality

The Conversations page shows the list, and one sentence about groups that are not available goes. No words on a page change; a group stands where chats and projects stand. No page changes for the placing. No page for the three tests.

## 6c. Delight the user

The list of chats is there at once, and what belongs together stands together.

The pictures come from a real browser with invented content.

The list of conversations while one machine is off, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/conversations-without-waiting/before-list-390.png
- After: upgrades/side-effects/shots/conversations-without-waiting/after-list-390.png

- Before: upgrades/side-effects/shots/conversations-without-waiting/before-list-1280.png
- After: upgrades/side-effects/shots/conversations-without-waiting/after-list-1280.png

A new group while the shared record is not ready, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/conversations-without-waiting/before-saved-390.png
- After: upgrades/side-effects/shots/conversations-without-waiting/after-saved-390.png

- Before: upgrades/side-effects/shots/conversations-without-waiting/before-saved-1280.png
- After: upgrades/side-effects/shots/conversations-without-waiting/after-saved-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added by any of the four. The list adds no loop. The groups add no loop. The placing adds no loop. The three tests add no loop.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - Conversations lists the chats without waiting for every machine: 2026-12-29 #5632 "The owner can move a chat with a tap at any time"; 2026-12-27 #5453 "The Inbox also counts older project conversations"; 2026-12-28 #5626 "The tree of conversations is complete at any size".
  - Chats that belong together stand in a group without being a project: 2026-12-28 #5623 "Chats can stand under their project, and the owner decides"; 2026-12-28 #5623 "Group: chats can stand under their project, and the owner decides"; 2026-12-28 #5626 "The tree of conversations is complete at any size".
  - A new chat can be placed under a group: 2026-12-29 #5632 "A project that belongs to a larger one stands under it"; 2026-12-28 #5623 "Chats can stand under their project, and the owner decides"; 2026-12-28 #5623 "Group: chats can stand under their project, and the owner decides".
  - Three tests bring their own clock: 2026-12-29 #5685 "The prices in the go-live tests do not run out"; 2026-12-24 #5140 "The deadline boundary of the opening read runs on a made clock"; 2026-12-25 #5202 "A test of the quality page survives a clock set back".
- **Differs:** The project list existed and answers in the same shape; only the shared record was asked before. Projects could hold chats before; a group does so without being a project. A project could take a new chat before; a group can now too. Other tests already bring their own clock; these three now do the same.

## Constitution check

Checked for each change by 30 December 2026 (one check for the list; one check for the groups; one check for the placing; one check for the dates), every run completed; every point is answered in the member's record: One completed check for the list with one possible point, answered in its record, One completed check for the groups, its possible points answered in its record, One completed check for the placing, its possible points answered in its record, One completed check for the dates with two possible points, all answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/conversations-without-waiting/before-list-390.png, upgrades/side-effects/shots/conversations-without-waiting/after-list-390.png, upgrades/side-effects/shots/conversations-without-waiting/before-saved-390.png, upgrades/side-effects/shots/conversations-without-waiting/after-saved-390.png, upgrades/side-effects/shots/conversations-without-waiting/before-list-1280.png, upgrades/side-effects/shots/conversations-without-waiting/after-list-1280.png, upgrades/side-effects/shots/conversations-without-waiting/before-saved-1280.png, upgrades/side-effects/shots/conversations-without-waiting/after-saved-1280.png. Before, the page says "Working locally. The agreed view is unavailable." and shows no chat. Now All lists the five invented chats, Garden to Summer trip, and has a search field. For a new group the first view says "No groups yet. Your conversations are in All." and below it "New group - saved, but not shown as a group yet." at 390 points; at 1280 points this line lies below the edge of the picture.

## Member: Conversations lists the chats without waiting for every machine

- **Harm:** The list and the tree of Conversations were refused as long as the record shared by all machines was not ready. That record opens only when every machine that signed it answers. The project list on the same machine held the chats and their projects the whole time. Found in the code on 29 December 2026.
- **Smallest change:** While the shared record is not ready, the list and the tree are answered from the project list, in the same shape as before. One new setting, off unless it is set, lets the shared record rest on a machine that holds none of it.
- **Left out on purpose:** No code of the shared record is removed. A machine that rests still takes the signed start of the record from a leading machine that does not rest; it stores it and opens nothing. Where the owner’s corrections are switched off, the project list does not answer, so a resting machine then gives no list at all. While the record rests or is not ready, the history of a chat on the Conversations page stays unavailable, as before. Eight cases fail on the code before the change, exactly the ones that were planned. Five fail on their assertion; they are the proof. Three cannot run without the change; no proof of the old fault: one calls a function that is new, two read whether the shared record rests, and that value is new.

### Summary of the change

src/server/chatMovePlaces.ts builds the list and the tree from the project list with the read model of the shared record. Both places that serve these addresses ask it only when the shared record is not ready. src/server/ConversationGraphDefault.ts knows whether the record rests and then opens nothing, asks nobody and starts nothing. The page says what is true in each case.

### Decision-point inventory

One is added: whether the shared record rests on this machine. It follows from two facts, the setting and whether the machine holds any part of the record. No text is interpreted.

### 1. Over-block

With the owner’s corrections switched off, the project list does not answer, and a resting machine then refuses for as long as it rests.

### 2. Under-block

A resting machine still takes and stores the signed start of the record from a leading machine that does not rest. It opens nothing with it.

### 3. Level-of-abstraction fit

Simplest sound route: The two servers behind the existing addresses. The page and the apps keep one way of asking.

### Framework generality

The change is in the server and the dashboard. It does not depend on the agent framework.

### 4. Signal and authority

Only the verified owner gets the list and the tree, as before. Every chat is asked for with the viewer’s own right before it is counted, searched or named. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The move of a chat by the owner stays as it is. When the shared record is ready, it answers itself. When a machine holds a part of the record, the setting has no effect there.

### 6. External surfaces

The Conversations page on the web, and the list and the tree that the phone and Mac apps read. The addresses stay. One sentence goes, one short one comes in one case, and the words for saved changes no longer speak of waiting while the record rests.

### 6b. Operator-surface quality

The owner has nothing to choose. The page opens with the groups. As long as there is none, it says that the conversations are in “All”, one tap away. It speaks of something missing only when something is missing.

### 6c. Delight the user

Eight pictures with invented names show the list and a saved group, before and after, at 390 and 1280 pixels. Before, the page showed no chat at all, only a notice that the agreed view was unavailable. Now all five chats stand in the list at once, and a group that was just made stands on a card as a saved change. The picture at 390 pixels shows its whole sentence, “saved, but not shown as a group yet”; at 1280 pixels that sentence lies below the visible part.

1. Clear visual hierarchy: title, search and the list lead; a saved change stands on its own card below them.
2. One obvious next action: with no group yet, the page points to “All”, one tap away.
3. Calm spacing and type: the list and the card use the forms the page already has.
4. No internal ids or raw formatting: plain words only.
5. At 390 pixels everything fits the width.

The list, invented names. Phone

- Before: upgrades/side-effects/shots/conversations-without-waiting/before-list-390.png

![Before: the list, invented names. Phone](shots/conversations-without-waiting/before-list-390.png)

- After: upgrades/side-effects/shots/conversations-without-waiting/after-list-390.png

![After: the list, invented names. Phone](shots/conversations-without-waiting/after-list-390.png)

The list, invented names. Computer

- Before: upgrades/side-effects/shots/conversations-without-waiting/before-list-1280.png

![Before: the list, invented names. Computer](shots/conversations-without-waiting/before-list-1280.png)

- After: upgrades/side-effects/shots/conversations-without-waiting/after-list-1280.png

![After: the list, invented names. Computer](shots/conversations-without-waiting/after-list-1280.png)

A group that was just made, invented names. Phone

- Before: upgrades/side-effects/shots/conversations-without-waiting/before-saved-390.png

![Before: a group that was just made, invented names. Phone](shots/conversations-without-waiting/before-saved-390.png)

- After: upgrades/side-effects/shots/conversations-without-waiting/after-saved-390.png

![After: a group that was just made, invented names. Phone](shots/conversations-without-waiting/after-saved-390.png)

A group that was just made, invented names. Computer

- Before: upgrades/side-effects/shots/conversations-without-waiting/before-saved-1280.png

![Before: a group that was just made, invented names. Computer](shots/conversations-without-waiting/before-saved-1280.png)

- After: upgrades/side-effects/shots/conversations-without-waiting/after-saved-1280.png

![After: a group that was just made, invented names. Computer](shots/conversations-without-waiting/after-saved-1280.png)

### 7. Multi-machine posture

Each machine answers from its own copy of the project list, which the machines already share. A machine that is set to rest and holds none of the record asks no other machine for it, and refuses when another one asks it to start one. It still accepts the signed start of the record from a leading machine that does not rest. A machine that holds any part of the record goes on as before, whatever the setting says.

### 8. Rollback cost

Revert the commit. Nothing is stored in a new form. A machine that was set to rest opens the shared record again after the next start; a group saved meanwhile is still in the queue.

### Conclusion

The owner sees the chats, and in the apps their projects, without waiting for every machine. To be looked at after the installation: open Conversations on the web, the phone and the Mac while the shared record is not ready, and see the chats in the list on the web and under their projects in the apps.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or repeat is added. One existing timer does nothing while the record rests.

### Evidence pointers

tests/unit/console-conversations-v2-dom.test.ts, tests/integration/chat-move-places.test.ts, tests/integration/graph-default-peers.test.ts, tests/e2e/conversation-graph-surface-alive.test.ts. To be looked at after the installation: open Conversations on the web, the phone and the Mac while the shared record is not ready, and see the chats in the list on the web and under their projects in the apps.

### Seen before

- **Searched:** the four reading routes of the shared record, both places that serve them, the page, the readers in the phone and Mac apps.
- **Found:** the page of one chat and the list of places to move it to already answer from the project list. The list and the tree did not.
- **Reused:** the read model of the shared record, its limits and pages, the check of what a person may see, and the rule for which chats belong to which project.
- **What was asked for:** the chats must be visible in the web dashboard and in the phone and desktop apps. The answer therefore stays in the shape that the page and both apps already read.

### Constitution check

Checked once on 30 December 2026 against 113 standards. One possible violation was named.

- **Proof on the real surface (Rule 62).** Before the landing, the page itself was opened with invented conversations at two widths, before and after the change, and the reviewer opened all eight pictures. The phone and Mac apps were not opened. The look at the installed page, the phone and the Mac is tracked and due by 10 January 2027. Until it has been made, this change is not called done to anyone.

### Second-pass review

**Reviewer:** Claude Builder Four, who did not write the change. Read on 29 December 2026.
**Verdict:** PASS on the code

By reading; the reader ran nothing. The first reading asked for three repairs, and all three are in the final change. A resting machine now refuses when another machine asks it to start the shared record, before any key or letter is made. A machine that holds groups and has not opened them yet says so on the page. A group made while the record rests names no machine it waits for.

A folder that cannot be read counts as holding a record, so such a machine goes on as before.

Two limits were asked for and are in this paper: a resting machine still takes the signed start of the record from a leading machine that does not rest, and with the owner’s corrections switched off the project list does not answer.

Eight cases fail on the code before the change, exactly the ones that were planned. Five fail on their assertion; they are the proof. Three cannot run without the change; no proof of the old fault: one calls a function that is new, two read whether the shared record rests, and that value is new. The reader ran none of them.

The eight pictures (before and after, the list and a saved new group, 390 and 1280 wide) were **opened by the reviewer** on 30 December 2026: before-list-390.png, before-list-1280.png, before-saved-390.png, before-saved-1280.png, after-list-390.png, after-list-1280.png, after-saved-390.png, after-saved-1280.png. Before, the page names no conversation and says that the agreed view is unavailable. After, the five invented conversations stand in the list at once, with Overview, All and Search above them. After a new group was saved, the page says 'No groups yet. Your conversations are in All.' and shows the saved change on a card. At 390 the card says 'New group · saved, but not shown as a group yet.'; at 1280 that sentence and the two buttons of the card lie below the visible part of the picture. Nothing overlaps or is cut at the side.

Tier 1. Runtime file: src/server/chatMovePlaces.ts, src/server/conversationGraphRoutes.ts, src/server/ConversationGraphDefault.ts, src/server/ConversationGraphDefaultSurface.ts, src/server/ConversationGraphSurface.ts, src/server/AgentServer.ts, src/commands/server.ts, src/core/types.ts, src/data/awareness/phone-conversation-tree.md, dashboard/console/conversations-model.js, dashboard/console/conversation-pending.js. Test file: tests/unit/console-conversations-v2-dom.test.ts, tests/integration/chat-move-places.test.ts, tests/integration/graph-default-peers.test.ts, tests/e2e/conversation-graph-surface-alive.test.ts.

- **Harm removed.** The list and the tree of Conversations were refused as long as the record shared by all machines was not ready. That record opens only when every machine that signed it answers. The project list on the same machine held the chats and their projects the whole time. Found in the code on 29 December 2026.
- **Smallest change.** While the shared record is not ready, the list and the tree are answered from the project list, in the same shape as before. One new setting, off unless it is set, lets the shared record rest on a machine that holds none of it.
- **Left out on purpose.** No code of the shared record is removed. A machine that rests still takes the signed start of the record from a leading machine that does not rest; it stores it and opens nothing. Where the owner’s corrections are switched off, the project list does not answer, so a resting machine then gives no list at all. While the record rests or is not ready, the history of a chat on the Conversations page stays unavailable, as before. Eight cases fail on the code before the change, exactly the ones that were planned. Five fail on their assertion; they are the proof. Three cannot run without the change; no proof of the old fault: one calls a function that is new, two read whether the shared record rests, and that value is new.
- **Over-block and under-block.** The list and the tree are refused in fewer cases than before. A request to start the shared record is refused in one more case: by a machine that is set to rest and has no record. That is meant. With the owner’s corrections switched off, a resting machine gives no list.
- **Failure.** If the project list cannot be read or is switched off, the answer is the same refusal as before. If the folder of the shared record cannot be read, the machine counts as holding a record and goes on as before.
- **Does the server wait?** No. The answer is built from lists the server already keeps. While the record rests, the timer that looks after it does nothing.
- **Layer and authority.** Only the verified owner gets the list and the tree, as before. Every chat is asked for with the viewer’s own right before it is counted, searched or named. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine answers from its own copy of the project list, which the machines already share. A machine that is set to rest and holds none of the record asks no other machine for it, and refuses when another one asks it to start one. It still accepts the signed start of the record from a leading machine that does not rest. A machine that holds any part of the record goes on as before, whatever the setting says.
- **External surfaces.** The Conversations page on the web, and the list and the tree that the phone and Mac apps read. The addresses stay. One sentence goes, one short one comes in one case, and the words for saved changes no longer speak of waiting while the record rests.
- **Rollback.** Revert the commit. Nothing is stored in a new form. A machine that was set to rest opens the shared record again after the next start; a group saved meanwhile is still in the queue.
- LIVE: on with the installation. The setting that lets the shared record rest is off by default. After the installation comes a look at the saved changes of each machine; it is switched on for each machine by the agent itself after that look, planned for January 2

### Seen before

- **Searched:** the four reading routes of the shared record, both places that serve them, the page, the readers in the phone and Mac apps.
- **Found:** the page of one chat and the list of places to move it to already answer from the project list. The list and the tree did not.
- **Reused:** the read model of the shared record, its limits and pages, the check of what a person may see, and the rule for which chats belong to which project.
- **What was asked for:** the chats must be visible in the web dashboard and in the phone and desktop apps. The answer therefore stays in the shape that the page and both apps already read.

### Constitution check

Checked once on 30 December 2026 against 113 standards. One possible violation was named.

- **Proof on the real surface (Rule 62).** Before the landing, the page itself was opened with invented conversations at two widths, before and after the change, and the reviewer opened all eight pictures. The phone and Mac apps were not opened. The look at the installed page, the phone and the Mac is tracked and due by 10 January 2027. Until it has been made, this change is not called done to anyone.

### Framework generality

The change is in the server and the dashboard. It does not depend on the agent framework.

## Member: Chats that belong together stand in a group without being a project

- **Harm:** Conversations that belong together but are no project could not be shown together. Each stood alone in the list. Seen in the code on 29 December 2026: only a project could hold chats together.
- **Smallest change:** One new kind of record in the store of the project list: a title with either a list of chats, or one chat that stands for itself and everything under it. The existing readers show it as a group.
- **Left out on purpose:** The owner cannot yet move a chat into such a group with a tap, turn a group into a project, or get groups suggested. App chats of a group appear on another machine only when that machine lists them itself. Until then the group shows with fewer chats, or not at all if fewer than two remain. Where the owner’s corrections are switched off, the project list does not answer and shows no group. While the shared record is ready and answers itself, these groups are not shown. Seven cases fail on the code before the change, exactly the ones that were planned. One fails on its assertion; it is the proof. Six cannot run without the change; no proof of the old fault: five call a function that is new, one asks the address for groups, and that is new too.

### Summary of the change

src/core/ChiefOfStaffStore.ts gets the record of a group and the question which chats it holds now. src/core/ChatPlacements.ts makes, lists and takes back groups. src/server/chatMovePlaces.ts shows them through the read model of the shared record. src/server/routes.ts serves the two addresses.

### Decision-point inventory

One is added: whether a chat may be in a group. The code decides by facts it can read: the projects, the place of the chat, the choices of the owner, other groups and the right to see the chat. No text is interpreted. Which chats belong together is the judgment of the agent that makes the group.

### 1. Over-block

One chat that has another place refuses the whole group. The answer names it, so the agent can send the group again without it.

### 2. Under-block

Two machines that led one after the other could each write a group with the same chat. It is then shown in the first group only.

### 3. Level-of-abstraction fit

Simplest sound route: The store of the project list, because a group is a statement about where chats belong, and this store already reaches every machine.

### Framework generality

The change is in the server and its store. It does not depend on the agent framework.

### 4. Signal and authority

Only a caller with the agent’s own key can make a group or take it back. A place the owner chose always wins over a list. Whoever may not see the chat a group is made of, or sees fewer than two of its chats, gets neither title nor count. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

Which chats belong together is judged by the agent in its conversation, with their content before it. The code only checks facts. No model call is added.

### 5. Interactions

Placing chats under projects stays as it is. A chat under a project is shown there and in no group. A group made of a chat that is a project waits until the project has ended.

### 6. External surfaces

Groups appear in the list and the tree of Conversations on the web and in the apps. Two new addresses serve the agent. No page file changes.

### 7. Multi-machine posture

Only the leading machine writes a group. The record goes to the other machines with the project list. A machine with an older version keeps the record and does not show it; it may keep a shortened copy, and whether the full one comes back after its update was not read to the end. A Telegram chat that only another machine lists counts and stands there as “Conversation”. An app chat counts on another machine only once that machine lists it itself.

### 8. Rollback cost

Revert the commit. No chat has been moved. Group records stay in the store, and the older version keeps them without showing them.

### Conclusion

Related conversations can be kept together without calling them a project. To be looked at after the installation: one real group with the same chats on the web, the phone and the Mac, once with each machine that can lead.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or repeat is added. The same group sent twice stays one group.

### Evidence pointers

tests/unit/chat-placements.test.ts, tests/integration/chat-move-places.test.ts, tests/e2e/conversation-graph-surface-alive.test.ts. To be looked at after the installation: one real group with the same chats on the web, the phone and the Mac, once with each machine that can lead.

### Seen before

- **Searched:** the store of the project list, the placing of chats, the groups of the shared record, the page, the readers in the phone and Mac apps.
- **Found:** both apps and the page already show an ordinary group. The store keeps kinds of records it does not know, so an older version does not lose them.
- **Reused:** the store and its exchange between machines, the read model of the shared record, the check of what a person may see, and the rule that a place chosen by the owner wins.
- **What was asked for:** a project is called a project, and chats that are related without one stand in a group. A group therefore never carries the project label, and a chat of a project is in no group.

### Constitution check

Checked once on 29 December 2026 against 113 standards. Four possible violations were named.

- **Machines can show different members (Rule 31).** True for app chats, and only until the other machine lists the chat itself. The record of the group is the same everywhere. Naming a chat that a machine does not know could show a chat whose rights that machine cannot check. The limit is named under “Left out”.
- **An older version may keep a shortened copy (Rule 2).** True while machines run different versions. The older version shows no groups at all, so nobody sees a wrong one. The group can be made again. The limit is named under “Multi-machine posture”.
- **Fixed limits (Judgment Within Floors).** A group with fewer than two visible chats would tell a person that a hidden chat exists, and its title could name it. This is a rule about who may see what, so the code decides it. Which chats belong together stays the judgment of the agent.
- **The look after the installation (Rule 83).** The look at one real group is tracked and planned for 10 January 2027.

### Second-pass review

**Reviewer:** Claude Builder Four read the code and Identity and Security read who may see what, both on 29 December 2026. Neither wrote the change.
**Verdict:** PASS from both

By reading; neither ran anything. The first reading of the code found two faults, and both are repaired. A group made of a hidden chat could give away its name through two visible chats under it; now the right to see that chat is asked as well, also for the agent’s own list. A member that only another machine lists dropped out and could take the whole group with it; such Telegram chats now count the same in the list and in the tree.

Identity and Security confirmed that a hidden place reveals neither group nor title, and that chats from another machine appear only as the rows the project list already uses for the owner.

One limit was asked for and is in this paper: app chats of a group appear on another machine only once that machine lists them itself.

Seven cases fail on the code before the change, exactly the ones that were planned. One fails on its assertion; it is the proof. Six cannot run without the change; no proof of the old fault: five call a function that is new, one asks the address for groups, and that is new too. The reader ran none of them.

Tier 1. Runtime file: src/core/ChiefOfStaffStore.ts, src/core/ChatPlacements.ts, src/core/ChiefOfStaffLoop.ts, src/core/CreationPlacementSnapshot.ts, src/server/chatMovePlaces.ts, src/server/AgentServer.ts, src/server/CapabilityIndex.ts, src/server/routes.ts, src/data/awareness/chat-placements.md. Test file: tests/unit/chat-placements.test.ts, tests/integration/chat-move-places.test.ts, tests/e2e/conversation-graph-surface-alive.test.ts.

- **Harm removed.** Conversations that belong together but are no project could not be shown together. Each stood alone in the list. Seen in the code on 29 December 2026: only a project could hold chats together.
- **Smallest change.** One new kind of record in the store of the project list: a title with either a list of chats, or one chat that stands for itself and everything under it. The existing readers show it as a group.
- **Left out on purpose.** The owner cannot yet move a chat into such a group with a tap, turn a group into a project, or get groups suggested. App chats of a group appear on another machine only when that machine lists them itself. Until then the group shows with fewer chats, or not at all if fewer than two remain. Where the owner’s corrections are switched off, the project list does not answer and shows no group. While the shared record is ready and answers itself, these groups are not shown. Seven cases fail on the code before the change, exactly the ones that were planned. One fails on its assertion; it is the proof. Six cannot run without the change; no proof of the old fault: five call a function that is new, one asks the address for groups, and that is new too.
- **Over-block and under-block.** A group is refused as a whole when one of its chats belongs to a project, has a place the owner chose, is in another group or may not be shown. Each such chat is named with its reason, and nothing is written.
- **Failure.** If the store cannot be read or written, the group is refused with its reason. A group record this version cannot read is kept and shown nowhere.
- **Does the server wait?** No. A group is one short record, and reading it uses the list the server already keeps.
- **Layer and authority.** Only a caller with the agent’s own key can make a group or take it back. A place the owner chose always wins over a list. Whoever may not see the chat a group is made of, or sees fewer than two of its chats, gets neither title nor count. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the leading machine writes a group. The record goes to the other machines with the project list. A machine with an older version keeps the record and does not show it; it may keep a shortened copy, and whether the full one comes back after its update was not read to the end. A Telegram chat that only another machine lists counts and stands there as “Conversation”. An app chat counts on another machine only once that machine lists it itself.
- **External surfaces.** Groups appear in the list and the tree of Conversations on the web and in the apps. Two new addresses serve the agent. No page file changes.
- **Rollback.** Revert the commit. No chat has been moved. Group records stay in the store, and the older version keeps them without showing them.
- LIVE: on with the installation. A group appears when the agent makes the first one

### Seen before

- **Searched:** the store of the project list, the placing of chats, the groups of the shared record, the page, the readers in the phone and Mac apps.
- **Found:** both apps and the page already show an ordinary group. The store keeps kinds of records it does not know, so an older version does not lose them.
- **Reused:** the store and its exchange between machines, the read model of the shared record, the check of what a person may see, and the rule that a place chosen by the owner wins.
- **What was asked for:** a project is called a project, and chats that are related without one stand in a group. A group therefore never carries the project label, and a chat of a project is in no group.

### Constitution check

Checked once on 29 December 2026 against 113 standards. Four possible violations were named.

- **Machines can show different members (Rule 31).** True for app chats, and only until the other machine lists the chat itself. The record of the group is the same everywhere. Naming a chat that a machine does not know could show a chat whose rights that machine cannot check. The limit is named under “Left out”.
- **An older version may keep a shortened copy (Rule 2).** True while machines run different versions. The older version shows no groups at all, so nobody sees a wrong one. The group can be made again. The limit is named under “Multi-machine posture”.
- **Fixed limits (Judgment Within Floors).** A group with fewer than two visible chats would tell a person that a hidden chat exists, and its title could name it. This is a rule about who may see what, so the code decides it. Which chats belong together stays the judgment of the agent.
- **The look after the installation (Rule 83).** The look at one real group is tracked and planned for 10 January 2027.

### Framework generality

The change is in the server and its store. It does not depend on the agent framework.

## Member: A new chat can be placed under a group

- **Harm:** When a project ends and stays together as a group, the agent could not add a new chat to it. The placing accepted only a project and refused every other place. Found by reading on 29 December 2026.
- **Smallest change:** One condition: the chat a group is made of, and the chats under it, count as a place like those of a project.
- **Left out on purpose:** A group that lists its chats takes no chat this way, because it has no chat to stand under. The owner cannot yet choose a group as the place when moving a chat with a tap. App chats of a group appear on another machine only when that machine lists them itself. With the owner’s corrections switched off, the project list does not answer and shows no group. Two cases fail on the code before the change, exactly the ones that were planned. Both fail on their assertion, because the place is still refused there; they are the proof. Every case can run without the change.

### Summary of the change

src/core/ChatPlacements.ts accepts the chat a live group is made of, and the chats under it, as the end of its walk upwards. The writing step knows that chat too, because an ended project’s own chat can have no place of its own.

### Decision-point inventory

One is widened: whether a chat may stand under another one. The code decides by facts it can read: projects, live groups, the choices of the owner, loops and the right to see each chat above. No text is interpreted.

### 1. Over-block

A chat cannot be placed under a member of a group that only lists its chats.

### 2. Under-block

A chat that stands in a group’s list can also be placed under another group. It is then shown in the first one only.

### 3. Level-of-abstraction fit

Simplest sound route: The one check that already decides where the agent may place a chat.

### Framework generality

The change is in the server. It does not depend on the agent framework.

### 4. Signal and authority

The placing keeps its rights and its proof. The place the owner chose always wins, and a chat that may not be shown is neither placed nor used as a place. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Taking back a batch or a single chat works as before. A group that has become a project again takes chats as a project does.

### 6. External surfaces

A placed chat appears under the group in Conversations on the web and in the apps. No address and no page is new.

### 7. Multi-machine posture

Only the leading machine places a chat, as before. The place goes to the other machines with the project list. A machine with an older version shows the chat under the same chat, without the group around it.

### 8. Rollback cost

Revert the commit. Chats placed under a group stay under the same chat, and each batch can still be taken back.

### Conclusion

A chat that comes later can join its group. To be looked at after the installation: place one new chat under a real group and see it there on the web and in the apps.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or repeat is added.

### Evidence pointers

tests/unit/chat-placements.test.ts. To be looked at after the installation: place one new chat under a real group and see it there on the web and in the apps.

### Seen before

- **Searched:** the placing of chats, its undo and the groups of the change before this one.
- **Found:** the check walks up from the new place and wanted to meet a project. Loops, hidden chats and the choice of the owner are checked in the same walk.
- **Reused:** the whole check. It only accepts one more kind of place at its end.
- **What was asked for:** a group may become a project later. A chat added to the group stands under the same chat before and after such a change.

### Constitution check

Checked once on 29 December 2026 against 113 standards. Two possible violations were named.

- **App chats of a group and other machines.** The place of a chat goes to every machine with the project list. Only an app chat that a machine does not list itself is missing there, until it does. This comes from the change before this one, and it is named under “Left out”.
- **Proof on the real surface (Rule 62).** The change adds no page and no address. The look at one real group after the installation is tracked and planned for 10 January 2027.

### Second-pass review

**Reviewer:** Claude Builder Four, who did not write the change. Read on 29 December 2026.
**Verdict:** PASS on the code

By reading; the reader ran nothing. A loop, a hidden chat above and the choice of the owner are refused before the new condition is reached, as under a project. The change before this one was repaired afterwards; the own lines here stayed the same, compared by the reader.

One effect was named and is in this paper: a chat from the list of one group can be placed under another group and is then shown in the first one only.

Two cases fail on the code before the change, exactly the ones that were planned. Both fail on their assertion, because the place is still refused there; they are the proof. Every case can run without the change. The reader ran none of them.

Tier 1. Runtime file: src/core/ChatPlacements.ts, src/data/awareness/chat-placements.md. Test file: tests/unit/chat-placements.test.ts.

- **Harm removed.** When a project ends and stays together as a group, the agent could not add a new chat to it. The placing accepted only a project and refused every other place. Found by reading on 29 December 2026.
- **Smallest change.** One condition: the chat a group is made of, and the chats under it, count as a place like those of a project.
- **Left out on purpose.** A group that lists its chats takes no chat this way, because it has no chat to stand under. The owner cannot yet choose a group as the place when moving a chat with a tap. App chats of a group appear on another machine only when that machine lists them itself. With the owner’s corrections switched off, the project list does not answer and shows no group. Two cases fail on the code before the change, exactly the ones that were planned. Both fail on their assertion, because the place is still refused there; they are the proof. Every case can run without the change.
- **Over-block and under-block.** The placing refuses in fewer cases than before. A chat of a group that only lists its chats is still refused as a place, with the reason that stands there today.
- **Failure.** If the store cannot be read, the whole batch is refused with its reason, as before. If a place was not written, the chats meant to stand under it are left out too.
- **Does the server wait?** No. The groups are read together with the list that the check already uses.
- **Layer and authority.** The placing keeps its rights and its proof. The place the owner chose always wins, and a chat that may not be shown is neither placed nor used as a place. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the leading machine places a chat, as before. The place goes to the other machines with the project list. A machine with an older version shows the chat under the same chat, without the group around it.
- **External surfaces.** A placed chat appears under the group in Conversations on the web and in the apps. No address and no page is new.
- **Rollback.** Revert the commit. Chats placed under a group stay under the same chat, and each batch can still be taken back.
- LIVE: on with the installation

### Seen before

- **Searched:** the placing of chats, its undo and the groups of the change before this one.
- **Found:** the check walks up from the new place and wanted to meet a project. Loops, hidden chats and the choice of the owner are checked in the same walk.
- **Reused:** the whole check. It only accepts one more kind of place at its end.
- **What was asked for:** a group may become a project later. A chat added to the group stands under the same chat before and after such a change.

### Constitution check

Checked once on 29 December 2026 against 113 standards. Two possible violations were named.

- **App chats of a group and other machines.** The place of a chat goes to every machine with the project list. Only an app chat that a machine does not list itself is missing there, until it does. This comes from the change before this one, and it is named under “Left out”.
- **Proof on the real surface (Rule 62).** The change adds no page and no address. The look at one real group after the installation is tracked and planned for 10 January 2027.

### Framework generality

The change is in the server. It does not depend on the agent framework.

## Member: Three tests bring their own clock

### Three questions

1. **Harm removed, and how often:** on 29 December 2026 a test with a fixed date ran out and every full test run failed until its repair had landed. A measurement with the test clock 60 days ahead found three more test files of the same kind: they would turn red on 31 January, about 2 February and on 28 February 2027.
2. **Smallest change:** each of the three gives the store it tests its own clock, or works out its date from today. No case less, no check weaker, no time limit changed.
3. **Left out on purpose:** the product code, which keeps readings for 90 days and finished repairs for 180 days on purpose. A rule against fixed dates in tests: most of them are harmless.

### What is known and what is inferred

- The same measurement found a fourth date, 30 January 2027: rows of the stall table for Antigravity that nobody has reviewed. That deadline is meant to turn red; it needs a review, not a change of a test, and is not part of this change.
- The measurement cannot see everything: files a test writes keep the real time, and a program started without the shift keeps the real date.

### What changes

- `BlockerLifecycleService-ladderHooks.test.ts`: the record gets the same clock as the service it is tested with.
- `subscription-relogin-store-login-method.test.ts`: the store reads one day after the repair written into it.
- `maturation-outcome-route.test.ts`: its day is noon of yesterday instead of a day in November, because one of its cases reads with the real clock.

### 1. Over-block

None. The cases check the same answers.

### 2. Under-block

The third file still works with the real date, so a fault on one special day of the year would show only on that day. One of its cases needs the real clock for the route it calls.

### 3. Level-of-abstraction fit

In the three tests themselves.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None.

### 5. Interactions

The two stores already accept a clock from their caller; nothing new was added for it.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: these cases give the same answer on every day. Longer keeping times in the product are out: they would only move the day. Failure prevented: every full run failing from one day to the next beside changes that have nothing to do with it. Guard: the clock each test hands over.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code only.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the whole test list, run with the test clock 14 and 60 days ahead, and every red file once more one day ahead as a control
- **Found:** the price test that ran out on 29 December 2026 and was repaired the same day; these three are what the measurement found beside it
- **Differs:** that repair came after the day. This one comes a month before.

### Constitution check

One run of the check was completed on 30 December 2026 at 02:23 against all 113 standards. It made two remarks. No test and no program code was changed for them.
(1) The 90 days for readings and the 180 days for finished repairs are fixed times without a reason. ANSWER: this change does not set them and does not touch them. They stand in the product code. Whether they are the right times is a question of its own.
(2) The paper names no standard it serves. ANSWER: it serves the standard that the test suite is green at all times. A test that fails on a certain day, although nothing is wrong, stops every change from landing.

### Second-pass review

**Reviewer:** Scaling the Test Line (did not write it): PASS on the code, read in full. No case is weaker. In the first file only the clean-up of finished repairs sees the invented clock. In the second all readings lie before the new clock, so its upper limit refuses none, and a time measurement there still uses the real clock. In the third the reader checked whether the hour of the day can change a result: it cannot, because the first reading has no upper age limit there.

# Side-Effects Review — Group: the owner can move a chat at any time, and a project stands under its larger one

**Version / slug:** `group-move-a-chat-and-nested-projects`

**Change class:** correction — corrects: observed: on 28 December 2026 the page for moving a chat said that conversations are not switched on, because the shared groups of the machines were not ready; and on 28 December 2026 a project whose record names a larger project stood beside it in the chat list, because the placing of chats refused the own chat of every project — surface: dashboard, the menu of a chat and the page of one conversation, and the chat list on the web

1. **Harm, one per member:** (1) The owner can move a chat only on a page that first asks the shared graph of all machines. That graph opens only when every signed machine is connected. Until then the page said that conversations are not switched on, and nobody could reach the last step, which worked. (2) The list of projects can say that a project belongs to a larger one. The chat list did not follow it, so the smaller project stayed beside the larger one.
2. **Smallest change:** (1) While the shared graph is not ready, and only then, the page is answered from the projects the chat list already shows. A second choice for the same chat replaces the first one that still waits. LIVE: on with the installation, where moving is switched on. (2) The existing placing takes the own chat of a project in exactly one case: the list of projects names this one parent. LIVE: on with the installation.
3. **Left out:** (1) When the shared graph is ready it answers everything itself, as before. Only the verified owner moves a chat, and the agent gets no part of it. The app has no screen for this yet. (2) A place the owner chose or removed counts as before. The smaller project stays a project of its own, with its members, its state, its memory and its rights. A project without a clear parent stays where it is.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The owner can move a chat with a tap at any time | group-move-a-chat-and-nested-projects.md | upgrades/side-effects/move-a-chat-and-nested-projects.eli16.md |
| A project that belongs to a larger one stands under it | group-move-a-chat-and-nested-projects.md | upgrades/side-effects/move-a-chat-and-nested-projects.eli16.md |

In `src/data/awareness/chat-placements.md` the first tells the agent that the owner can move a chat at any time, and the second that the own chat of a project goes only under the parent the list of projects names. In `src/server/AgentServer.ts` the first connects the places to choose from with the chat list, and the second hands the parents from the list of projects to the placing. The joined run tests both together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both make the chat list follow what is true: one the choice of the owner, one the list of projects, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** Moving is switched on by conversationGraph.correctionsEnabled, which stays as it is. For the placing of projects a revert does.

## Side-effects questions

1. **Over-block:** A second choice is refused while an earlier one is on its way and has no result yet. A project whose own name stands twice in the list, or whose chat holds a second project without the same parent, is not placed.
2. **Under-block:** A project whose own record says it is paused can still be chosen. If the list of projects names a wrong parent, the project is placed there; the owner can move it, or the batch is taken back.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Only the verified owner, and only where moving is switched on. What they could not see before is left out before it is searched, counted or named. The agent may do no more than before, except in the one case that the list of projects names. A decision of the owner always wins. See docs/signal-vs-authority.md.
5. **Interactions:** Both write the same record of places. A place the owner chose always wins over one the agent wrote. If the second choice cannot be written, the first one stays. If the list could not take a move, the answer does not claim that the list shows it. If the list of projects cannot be read, the whole batch is refused with a reason and nothing is written, as before.
6. **External surfaces:** Dashboard: Move in the menu of a chat, the page of one conversation, the sheet for choosing a place, and the words after the save; The chat list on the web can show a project under a larger one; no route is new.
7. **Multi-machine posture:** Each machine answers from its own copy of the record of places. A move is saved on the machine that took it and goes to the others when they are connected. The machine that leads reads its own list of projects and writes the record; the others receive it as before.
8. **Rollback cost:** revert the commit, or one member's files. An older version does not know the mark of a replaced move, so a first choice that still waits would count again beside the second; the list keeps the place it shows. Take the batch back first; an older version reads the record of a place as before.

## Framework generality

The change is in the server and the dashboard, the same for every engine. The list and the record are the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Moving a chat, joined with main, on 28 December 2026: without the change but with the new tests exactly the six planned cases of 36 fail, and one new test file does not load because it tests a new source file. With it all 2880 cases of 192 files pass; 11 more are switched off in main itself.
- The placing of projects, joined with main, on 28 December 2026: without the change but with the new tests exactly the six planned cases of 59 fail. With it all 3261 cases of 218 files pass; 11 more are switched off in main itself.

## 6b. Operator-surface quality

The menu of a chat, the page of one conversation and the sheet for choosing a place: the name leads, the places are plain buttons, and one button confirms. The chat list can show a project under a larger one; no text on a page changes.

## 6c. Delight the user

Nobody has to know what a shared graph is, or wait for a machine that is off.

The pictures come from a real browser with invented content.

The page of one chat, 390 points wide:

- Before: upgrades/side-effects/shots/move-a-chat-at-any-time/before-page-390.png
- After: upgrades/side-effects/shots/move-a-chat-at-any-time/after-page-390.png

The same page, 1280 points wide:

- Before: upgrades/side-effects/shots/move-a-chat-at-any-time/before-page-1280.png
- After: upgrades/side-effects/shots/move-a-chat-at-any-time/after-page-1280.png

The sheet for choosing a place. It could not be reached before, because the page above was the end of the way:

- Before: upgrades/side-effects/shots/move-a-chat-at-any-time/before-page-390.png
- After: upgrades/side-effects/shots/move-a-chat-at-any-time/after-places-390.png

The same sheet, 1280 points wide:

- Before: upgrades/side-effects/shots/move-a-chat-at-any-time/before-page-1280.png
- After: upgrades/side-effects/shots/move-a-chat-at-any-time/after-places-1280.png

After the save:

- Before: upgrades/side-effects/shots/move-a-chat-at-any-time/before-page-390.png
- After: upgrades/side-effects/shots/move-a-chat-at-any-time/after-saved-390.png

After the save, 1280 points wide:

- Before: upgrades/side-effects/shots/move-a-chat-at-any-time/before-page-1280.png
- After: upgrades/side-effects/shots/move-a-chat-at-any-time/after-saved-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Nothing repeats by itself; the page asks when the owner opens it. No new loop: a batch runs when it is ordered.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The last step already worked without the shared graph; the three steps before it did not. The parent stood in the list of projects already; no list of chats read it.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for moving a chat; one run for the placing of projects), every run completed; every point is answered in the member's record: One completed run for moving a chat on 28 December 2026 with five possible points; all are answered in its record, One completed run for the placing of projects on 28 December 2026 with two possible points; both are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/move-a-chat-at-any-time/before-page-390.png, upgrades/side-effects/shots/move-a-chat-at-any-time/after-page-390.png, upgrades/side-effects/shots/move-a-chat-at-any-time/before-page-1280.png, upgrades/side-effects/shots/move-a-chat-at-any-time/after-page-1280.png, upgrades/side-effects/shots/move-a-chat-at-any-time/after-places-390.png, upgrades/side-effects/shots/move-a-chat-at-any-time/after-places-1280.png, upgrades/side-effects/shots/move-a-chat-at-any-time/after-saved-390.png, upgrades/side-effects/shots/move-a-chat-at-any-time/after-saved-1280.png. Before, the page said that conversations are not switched on. Now it shows the chat by its name with the button Move, the places stand as plain buttons, and after the save it says where the move is saved and offers to choose another place.

## Member: The owner can move a chat with a tap at any time

- **Harm:** the owner can move a chat only on a page that first asks the shared graph of all machines for the chat, for the places to choose from, and for a check. That graph opens only when every signed machine is connected. Until then all three questions were refused, and the page said that conversations are not switched on. Only the last step, saving the move, worked, and nobody could reach it. Seen on 28 December 2026.
- **Smallest change:** while the shared graph is not ready, and only then, the three questions are answered from the projects the chat list already shows. A second choice for the same chat replaces the first one that still waits.
- **Left out on purpose:** when the shared graph is ready it answers everything itself, as before. The door stays the same: only the verified owner, and only where moving is switched on. The agent gets no part of it. The app has no screen for this yet.

### Summary of the change

src/server/chatMovePlaces.ts answers the chat, the places, the check and the last look before the save from the record of places. The two servers of these routes ask it only when the shared graph says that it is not ready. src/core/ConversationGraphQueuedIntent.ts lets a second choice take the place of a waiting first one, and names a save that is not finished, so that it can be begun again after a restart. The page shows the words that fit.

### Decision-point inventory

One is added: whether a chat may go to a place while the shared graph is not ready. The code decides by facts it can read: the verified owner, what may be shown to them, the projects of the list, and circles. No text is interpreted.

### 1. Over-block

If the list of projects cannot be read at that moment, the move is refused and nothing is saved. The owner can try again.

### 2. Under-block

A project whose own record says it is paused is still offered as a place.

### 3. Level-of-abstraction fit

Simplest sound route: the two servers behind the existing routes. The page keeps one way of asking, with or without the shared graph, and the app can use the same one.

### Framework generality

The change is in the server and the dashboard. It is the same for claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

The verified owner alone, and only where moving is switched on. Everything they could not see before is left out before it is searched, counted or named. The agent gets no way in. Its own placements keep the rule from before: a place the owner chose always wins. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The checks of the shared graph for conflicts stay and apply when it opens. A replaced move is not sent on. The agent’s batches keep leaving out a chat the owner has placed.

### 6. External surfaces

Dashboard: "Move" in the menu of a chat, the page of one conversation, the sheet for choosing a place, and the words after the save. No route is new. The two that read a chat and its places also take the short name of a chat, and an answer that comes from the projects says so.

### 6b. Operator-surface quality

The way to a move is three taps: Move in the menu of the chat, Move on its page, the project. A confirmation follows. The words say what is true now: that the list shows the chat there, and which machine still has to follow.

### 6c. Delight the user

Nobody has to know what a shared graph is, or wait for a machine that is off.

1. Clear visual hierarchy: the name of the chat leads; where the answer comes from stands below it in small words.
2. One obvious next action: Move, then the places as plain buttons, then one button to confirm.
3. Calm spacing and type: the places and the buttons after the save now stand apart; before they touched each other.
4. No internal ids or raw formatting: names of chats, projects and machines only.
5. Polish matched across surfaces: phone and computer show the same steps and the same words.

The pictures show made-up chats.

The page of one chat. Phone

- Before: upgrades/side-effects/shots/move-a-chat-at-any-time/before-page-390.png

![Before: the page of one chat, Phone](shots/move-a-chat-at-any-time/before-page-390.png)

- After: upgrades/side-effects/shots/move-a-chat-at-any-time/after-page-390.png

![After: the page of one chat, Phone](shots/move-a-chat-at-any-time/after-page-390.png)

The sheet for choosing a place. Before, it could not be reached: the page above was the end of the way. Phone

- Before: upgrades/side-effects/shots/move-a-chat-at-any-time/before-page-390.png

![Before: the way ended here, Phone](shots/move-a-chat-at-any-time/before-page-390.png)

- After: upgrades/side-effects/shots/move-a-chat-at-any-time/after-places-390.png

![After: the places to choose from, Phone](shots/move-a-chat-at-any-time/after-places-390.png)

After the choice. Before, no move could be made. Phone

- Before: upgrades/side-effects/shots/move-a-chat-at-any-time/before-page-390.png

![Before: no move was possible, Phone](shots/move-a-chat-at-any-time/before-page-390.png)

- After: upgrades/side-effects/shots/move-a-chat-at-any-time/after-saved-390.png

![After: the move is saved, Phone](shots/move-a-chat-at-any-time/after-saved-390.png)

The page of one chat. Computer

- Before: upgrades/side-effects/shots/move-a-chat-at-any-time/before-page-1280.png

![Before: the page of one chat, Computer](shots/move-a-chat-at-any-time/before-page-1280.png)

- After: upgrades/side-effects/shots/move-a-chat-at-any-time/after-page-1280.png

![After: the page of one chat, Computer](shots/move-a-chat-at-any-time/after-page-1280.png)

The sheet for choosing a place. Before, it could not be reached: the page above was the end of the way. Computer

- Before: upgrades/side-effects/shots/move-a-chat-at-any-time/before-page-1280.png

![Before: the way ended here, Computer](shots/move-a-chat-at-any-time/before-page-1280.png)

- After: upgrades/side-effects/shots/move-a-chat-at-any-time/after-places-1280.png

![After: the places to choose from, Computer](shots/move-a-chat-at-any-time/after-places-1280.png)

After the choice. Before, no move could be made. Computer

- Before: upgrades/side-effects/shots/move-a-chat-at-any-time/before-page-1280.png

![Before: no move was possible, Computer](shots/move-a-chat-at-any-time/before-page-1280.png)

- After: upgrades/side-effects/shots/move-a-chat-at-any-time/after-saved-1280.png

![After: the move is saved, Computer](shots/move-a-chat-at-any-time/after-saved-1280.png)

### 7. Multi-machine posture

Each machine answers from its own copy of the record of places. The move is saved on the machine that took it and goes to the others when they are connected. A second choice replaces a first one only while that first one still waits on the same machine; once it was handed on or reserved, the second is refused and nothing is saved.

### 8. Rollback cost

Revert the commit. An older version does not know the mark of a replaced move, so a first choice that still waits would count again beside the second; the list keeps the place it shows.

### Conclusion

A chat can be moved with a tap while the shared graph is not ready, and the last choice counts. The places are read from the copy of the record that the lists use; it is read again only when that copy is behind. The page was opened in Chrome with made-up chats at 390 and 1280 pixels, before and after.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, no repeat and no message is added.

### Evidence pointers

tests/unit/conversation-graph-queued-intent.test.ts, tests/unit/console-conversations-v2-dom.test.ts, tests/integration/chat-move-places.test.ts, tests/e2e/conversation-graph-surface-alive.test.ts. The places are read from the copy of the record that the lists use; it is read again only when that copy is behind. The page was opened in Chrome with made-up chats at 390 and 1280 pixels, before and after.

### Seen before

- **Searched:** the page for moving, the four routes it calls, the shared graph, the queue of waiting changes, the record of places, the two native apps, and open pull requests.
- **Found:** the last step already works without the shared graph and shows the move in the lists at once. The three steps before it did not.
- **Reused:** the existing routes, the existing check of the owner, the existing rule for what may be shown, the existing queue and the record of places.
- **Not a repeat:** the change below it writes a move into the lists at once; it does not offer places to choose from.
- **Honest limit:** without the shared graph only projects can be chosen, no groups. A chat that only another machine lists can be moved, but stands there without its name. A chat that is itself a project cannot be moved here.

### Constitution check

One completed run on 28 December 2026 at 21:08 Pacific, 113 standards, five possible points, all answered. After it one part was added to the code: a Telegram chat that only another machine lists can be moved too. It makes nothing else visible and is no place for other chats.

- **Why is a second move refused while the first one is on its way (Judgment Within Floors)?** While the first one has no result yet, nobody can say what the second one would replace. Two open moves of one chat would meet in the shared graph as a conflict that the owner has to sort out. So the page says that the first is still on its way, saves nothing, and the owner chooses again once it is through. As long as the first move only waits here, the second replaces it at once.
- **Why can a chat that is itself a project not be moved here (Boundaries Come From Governance)?** In this list a project is the heading its chats stand under. The placing of chats by the agent, already in the change below this one, keeps the same rule. When the shared graph is open it answers itself, with its own rules, as before.
- **Why is a save that was cut off not finished by itself (No Manual Work)?** The owner was never told that it was saved. Finishing it later, without them, could carry out a move they have given up. The page keeps the request and offers to repeat it with one tap; the same request then finishes the save.
- **What happens to the two records after going back to an older version (Cross-Store Coherence)?** The older version does not know the mark of a replaced move. Only a move that still waits at that moment is concerned, and the list keeps the place it shows. The rollback section names this; the owner can choose the place again.
- **Is it shown on the real page (Live-User-Channel Proof)?** The cases drive the real routes and the real server with made-up chats, and the page was opened in Chrome at both sizes. The proof with a real chat, moved on the web and back, is made after the installation. Until then it is not called done.

### Second-pass review

**Reviewer:** Identity and Security read the design once and the code after every change on 28 December 2026, opened all eight pictures, and wrote none of the change, the cases or this record.

**Verdict:** PASS

1. The reading of the design asked that every chat above is checked before its title is shown, that hidden chats are left out before the search and the count, and that everything is asked again at the save. All three are in the code and in the cases.
2. It asked that the words claim a moved list only when the list really took the move. The answer now says so only after reading the list.
3. The first reading of the code found that a second move was accepted while the first was already on its way. It is now refused before anything is written, and a case shows that the list and the queue stay as they were.
4. It found that a save cut off between its two files stopped the whole queue, and that the same request could not finish it. An unfinished save is now named, passed over, and begun again by the same request. A complete save that was damaged later is still refused.
5. The second reading passed. For the record it notes that a request number cut off in the middle must be repeated with the same content, and that the receiving machine keeps its older limit for a handed-on change.
6. The third and fourth reading passed. The project list judges a move only when the shared graph refuses its own pages, and a move that was saved is answered as saved also when a machine has dropped out of the group.

**Pictures:** Identity and Security opened upgrades/side-effects/shots/move-a-chat-at-any-time/before-page-390.png, upgrades/side-effects/shots/move-a-chat-at-any-time/after-page-390.png, upgrades/side-effects/shots/move-a-chat-at-any-time/after-places-390.png, upgrades/side-effects/shots/move-a-chat-at-any-time/after-saved-390.png, upgrades/side-effects/shots/move-a-chat-at-any-time/before-page-1280.png, upgrades/side-effects/shots/move-a-chat-at-any-time/after-page-1280.png, upgrades/side-effects/shots/move-a-chat-at-any-time/after-places-1280.png and upgrades/side-effects/shots/move-a-chat-at-any-time/after-saved-1280.png on 28 December 2026: the page before and after, the places to choose from, and the saved move. They show a move that waits for another machine, not one that has reached it.

Tier 1. Runtime file: src/server/chatMovePlaces.ts, src/core/ConversationGraphQueuedIntent.ts, src/core/ChiefOfStaffLoop.ts, src/core/CreationPlacementSnapshot.ts, src/server/AgentServer.ts, src/server/ConversationGraphDefaultSurface.ts, src/server/ConversationGraphOwnerChanges.ts, src/server/ConversationGraphSurface.ts, src/server/conversationGraphRoutes.ts, src/data/awareness/chat-placements.md, dashboard/console/chats.js, dashboard/console/console.css, dashboard/console/conversation-corrections.js, dashboard/console/conversation-pending.js, dashboard/console/conversations-model.js, dashboard/console/conversations.js. Test file: tests/unit/conversation-graph-queued-intent.test.ts, tests/unit/console-conversations-v2-dom.test.ts, tests/integration/chat-move-places.test.ts, tests/e2e/conversation-graph-surface-alive.test.ts.

- **Harm removed.** The owner can move a chat only on a page that first asks the shared graph of all machines for the chat, for the places to choose from, and for a check. That graph opens only when every signed machine is connected. Until then all three questions were refused, and the page said that conversations are not switched on. Only the last step, saving the move, worked, and nobody could reach it. Seen on 28 December 2026.
- **Smallest change.** While the shared graph is not ready, and only then, the three questions are answered from the projects the chat list already shows. A second choice for the same chat replaces the first one that still waits.
- **Left out on purpose.** When the shared graph is ready it answers everything itself, as before. The door stays the same: only the verified owner, and only where moving is switched on. The agent gets no part of it. The app has no screen for this yet.
- **Over-block and under-block.** Over-block: a second choice is refused while an earlier one is on its way and has no result yet. Under-block: a project whose own record says it is paused can still be chosen. Owner, right to see, project and circles are checked again at the save.
- **Failure.** What cannot be read is answered as not available, and the move is not saved. If the second choice cannot be written, the first one stays. If the move is saved but the list could not take it, the answer does not claim that the list shows it. Two limits stay as they were. A handed-on change that is cut off between its two files on the receiving machine is repaired when the sender repeats it. A request number that was cut off in the middle must be repeated with the same content; the page does that.
- **Does the server wait?** No.
- **Layer and authority.** The verified owner alone, and only where moving is switched on. Everything they could not see before is left out before it is searched, counted or named. The agent gets no way in. Its own placements keep the rule from before: a place the owner chose always wins. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine answers from its own copy of the record of places. The move is saved on the machine that took it and goes to the others when they are connected. A second choice replaces a first one only while that first one still waits on the same machine; once it was handed on or reserved, the second is refused and nothing is saved.
- **External surfaces.** Dashboard: "Move" in the menu of a chat, the page of one conversation, the sheet for choosing a place, and the words after the save. No route is new. The two that read a chat and its places also take the short name of a chat, and an answer that comes from the projects says so.
- **Rollback.** Revert the commit. An older version does not know the mark of a replaced move, so a first choice that still waits would count again beside the second; the list keeps the place it shows.
- LIVE: on with the installation, where moving is switched on.

### Seen before

- **Searched:** the page for moving, the four routes it calls, the shared graph, the queue of waiting changes, the record of places, the two native apps, and open pull requests.
- **Found:** the last step already works without the shared graph and shows the move in the lists at once. The three steps before it did not.
- **Reused:** the existing routes, the existing check of the owner, the existing rule for what may be shown, the existing queue and the record of places.
- **Not a repeat:** the change below it writes a move into the lists at once; it does not offer places to choose from.
- **Honest limit:** without the shared graph only projects can be chosen, no groups. A chat that only another machine lists can be moved, but stands there without its name. A chat that is itself a project cannot be moved here.

### Constitution check

One completed run on 28 December 2026 at 21:08 Pacific, 113 standards, five possible points, all answered. After it one part was added to the code: a Telegram chat that only another machine lists can be moved too. It makes nothing else visible and is no place for other chats.

- **Why is a second move refused while the first one is on its way (Judgment Within Floors)?** While the first one has no result yet, nobody can say what the second one would replace. Two open moves of one chat would meet in the shared graph as a conflict that the owner has to sort out. So the page says that the first is still on its way, saves nothing, and the owner chooses again once it is through. As long as the first move only waits here, the second replaces it at once.
- **Why can a chat that is itself a project not be moved here (Boundaries Come From Governance)?** In this list a project is the heading its chats stand under. The placing of chats by the agent, already in the change below this one, keeps the same rule. When the shared graph is open it answers itself, with its own rules, as before.
- **Why is a save that was cut off not finished by itself (No Manual Work)?** The owner was never told that it was saved. Finishing it later, without them, could carry out a move they have given up. The page keeps the request and offers to repeat it with one tap; the same request then finishes the save.
- **What happens to the two records after going back to an older version (Cross-Store Coherence)?** The older version does not know the mark of a replaced move. Only a move that still waits at that moment is concerned, and the list keeps the place it shows. The rollback section names this; the owner can choose the place again.
- **Is it shown on the real page (Live-User-Channel Proof)?** The cases drive the real routes and the real server with made-up chats, and the page was opened in Chrome at both sizes. The proof with a real chat, moved on the web and back, is made after the installation. Until then it is not called done.

### Framework generality

The change is in the server and the dashboard. It is the same for claude-code, codex-cli, gemini-cli or another framework.

## Member: A project that belongs to a larger one stands under it

- **Harm:** the list of projects can say that a project belongs to a larger one. The chat list did not follow it: the placing of chats refuses the own chat of every project, so the smaller project stayed beside the larger one. Seen on 28 December 2026 in a preview of the placing, which writes nothing.
- **Smallest change:** the existing placing takes the own chat of a project in exactly one case: the list of projects names this one parent. Nothing else is new, no route and no record.
- **Left out on purpose:** a place the owner chose or removed counts as before. The smaller project stays a project of its own, with its members, its state, its memory and its rights. A project without a clear parent stays where it is.

### Summary of the change

src/core/workFrontDoorsGraph.ts reads from the list of projects which chat stands under which other chat, and names only clear cases. src/core/ChatPlacements.ts allows the own chat of a project under exactly that parent and then checks the whole way up for a circle. src/core/ownerTreeProjectMembership.ts keeps a project in the list of a reader who may not see what stands above it. src/server/AgentServer.ts connects the first to the second.

### Decision-point inventory

One is widened: whether the own chat of a project may be placed. The code decides by facts it can read: the parent in the list of projects, a decision of the owner, a waiting change, and whether the chat may be shown. No text is interpreted.

### 1. Over-block

A chat that holds two projects is placed only if both name the same parent.

### 2. Under-block

The code trusts the parent that the list of projects names. It does not check that the two projects fit together.

### 3. Level-of-abstraction fit

Simplest sound route: the placing itself, which every batch already goes through. A second way of placing for projects would have needed its own undo and its own checks.

### Framework generality

The list and the record are the same for claude-code, codex-cli, gemini-cli or another framework.

### 4. Signal and authority

The agent may do no more than before, except in the one case the list of projects names. A decision of the owner always wins, whatever its time. The change gives no right to read a chat and binds no project. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

A reader who may see both projects gets the nesting that the list already draws. A reader who may see only the smaller one lost it from the web list before when something hidden stood above; now it stays there as its own project. A chat that is no project and stands under something hidden is still left out.

### 6. External surfaces

The chat list on the web can show a project under a larger one. No route is new. An answer that refused the own chat of every project now refuses it only when the list of projects does not name that parent.

### 7. Multi-machine posture

The machine that leads reads its own list of projects and writes the record; the others receive it as before. A removal the owner made on a machine that was away still wins when it arrives.

### 8. Rollback cost

Take the batch back, then revert the commit. An older version reads the record of a place as before.

### Conclusion

A project can be put under the larger project that the list of projects names, and it stays a project of its own. Each batch reads the list of projects one more time, from the copy the server already holds. No list of chats is read more often.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, no repeat and no message is added.

### Evidence pointers

tests/unit/work-front-doors-graph.test.ts, tests/unit/chat-placements.test.ts, tests/unit/owner-tree-project-membership.test.ts, tests/unit/conversation-graph-tree.test.ts, tests/integration/chat-placements-owner-move.test.ts, tests/e2e/chief-of-staff-alive.test.ts. Each batch reads the list of projects one more time, from the copy the server already holds. No list of chats is read more often.

### Seen before

- **Searched:** the placing of chats, the list of projects with its parent field, the readers that draw projects in the chat list, and open pull requests.
- **Found:** the parent field exists and is checked when it is written; no list of chats reads it.
- **Reused:** the existing batches with preview and undo, the existing record of places, the existing reading of nested projects.
- **Not a repeat:** six existing or new cases fail without the change.
- **Honest limit:** the native apps draw each project as its own section and need their own change to show one inside another.

### Constitution check

One completed run on 28 December 2026 at 21:55 Pacific, 113 standards, two possible points, both answered. No line of code changed after it.

- **Is the part in the native apps an untracked deferral (No Deferrals)?** No. It is an order of its own with an owner and a day: the next version of each app shows one project inside another, planned for 31 December 2026. If its review does not pass by then, the web shows the nesting and the apps show the two projects beside each other, as today. Nothing here waits for it.
- **Why is a project left out when its name stands twice (Judgment Within Floors)?** The name of a project is what the list uses to say which project is meant. If it stands twice with two chats, nobody can say from the list which of the two chats is the project's own, even if both entries name the same parent. A wrong guess would move a chat that is not the project. So the chat stays where it is, and nothing is lost: the owner can move it with a tap, and once the list is repaired the next batch places it.

### Second-pass review

**Reviewer:** Identity and Security read the design and then the code three times on 28 December 2026 and wrote none of the change, the cases or this record.

**Verdict:** PASS

1. Before the code, the reader asked for cases with members who may see only one of the two projects, and for missing, unclear, closed and circular parents. All are there.
2. The first reading of the code found that a project whose own name stands twice in the list was still placed. Such a chat now stays where it is, also when a second, clear project shares it.
3. It confirmed the changed line for a reader who may not see the larger project: the smaller one stays in the list, and nothing hidden is named.
4. The second reading passed, on the condition that the planned cases fail without the change and that tests and types are clean with it.
5. The full test run then found an older case that asked for the opposite of point 3 in the finished list. The case now asks for the new rule, no source line changed, and the third reading passed. For the record it notes that this case alone does not show whether a parent nobody can see marks the list as incomplete.

Tier 1. Runtime file: src/core/workFrontDoorsGraph.ts, src/core/ChatPlacements.ts, src/core/ownerTreeProjectMembership.ts, src/server/AgentServer.ts, src/data/awareness/chat-placements.md. Test file: tests/unit/work-front-doors-graph.test.ts, tests/unit/chat-placements.test.ts, tests/unit/owner-tree-project-membership.test.ts, tests/unit/conversation-graph-tree.test.ts, tests/integration/chat-placements-owner-move.test.ts, tests/e2e/chief-of-staff-alive.test.ts.

- **Harm removed.** The list of projects can say that a project belongs to a larger one. The chat list did not follow it: the placing of chats refuses the own chat of every project, so the smaller project stayed beside the larger one. Seen on 28 December 2026 in a preview of the placing, which writes nothing.
- **Smallest change.** The existing placing takes the own chat of a project in exactly one case: the list of projects names this one parent. Nothing else is new, no route and no record.
- **Left out on purpose.** A place the owner chose or removed counts as before. The smaller project stays a project of its own, with its members, its state, its memory and its rights. A project without a clear parent stays where it is.
- **Over-block and under-block.** Over-block: a project whose own name stands twice in the list, or whose chat holds a second project without the same parent, is not placed. Under-block: if the list of projects names a wrong parent, the project is placed there; the owner can move it, or the batch is taken back.
- **Failure.** If the list of projects cannot be read, the whole batch is refused with a reason and nothing is written, as before.
- **Does the server wait?** No.
- **Layer and authority.** The agent may do no more than before, except in the one case the list of projects names. A decision of the owner always wins, whatever its time. The change gives no right to read a chat and binds no project. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that leads reads its own list of projects and writes the record; the others receive it as before. A removal the owner made on a machine that was away still wins when it arrives.
- **External surfaces.** The chat list on the web can show a project under a larger one. No route is new. An answer that refused the own chat of every project now refuses it only when the list of projects does not name that parent.
- **Rollback.** Take the batch back, then revert the commit. An older version reads the record of a place as before.
- LIVE: on with the installation.

### Seen before

- **Searched:** the placing of chats, the list of projects with its parent field, the readers that draw projects in the chat list, and open pull requests.
- **Found:** the parent field exists and is checked when it is written; no list of chats reads it.
- **Reused:** the existing batches with preview and undo, the existing record of places, the existing reading of nested projects.
- **Not a repeat:** six existing or new cases fail without the change.
- **Honest limit:** the native apps draw each project as its own section and need their own change to show one inside another.

### Constitution check

One completed run on 28 December 2026 at 21:55 Pacific, 113 standards, two possible points, both answered. No line of code changed after it.

- **Is the part in the native apps an untracked deferral (No Deferrals)?** No. It is an order of its own with an owner and a day: the next version of each app shows one project inside another, planned for 31 December 2026. If its review does not pass by then, the web shows the nesting and the apps show the two projects beside each other, as today. Nothing here waits for it.
- **Why is a project left out when its name stands twice (Judgment Within Floors)?** The name of a project is what the list uses to say which project is meant. If it stands twice with two chats, nobody can say from the list which of the two chats is the project's own, even if both entries name the same parent. A wrong guess would move a chat that is not the project. So the chat stays where it is, and nothing is lost: the owner can move it with a tap, and once the list is repaired the next batch places it.

### Framework generality

The list and the record are the same for claude-code, codex-cli, gemini-cli or another framework.

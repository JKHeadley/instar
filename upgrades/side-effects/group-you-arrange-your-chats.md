# Side-Effects Review — Group: you arrange your chats yourself, and lists and cards stay right

**Version / slug:** `group-you-arrange-your-chats`

**Change class:** capability — ladder: not applicable: only the owner can use it, it deletes no conversation and can be undone right after the tap

1. **Harm, one per member:** (1) While the record shared by all machines rests, a group the owner made was saved but never shown, and no conversation could be put into it. A move was kept as a sealed file that waits for a record that does not open. Found in the code on 29 December 2026. (2) A group could be made and named on the page, but not taken away again. A group made by mistake stayed in the list. Seen in the code on 29 December 2026: the page of a group offered only its name. (3) The server keeps one complete reading of where each chat belongs. Every change of the project record made it worthless until the next one was done. A chat list asked for in that moment came without a single project, and nothing in the answer said so. A phone does not refresh by itself, so the chats stood outside their projects until the next refresh. (4) An agent could not take back or restore its own card once another computer had slept for fifteen minutes, even when that computer could read the change. The card stayed on the board and asked for attention that was no longer needed.
2. **Smallest change:** (1) While the shared record rests, Move, Undo, New group and the name of a group are written straight into the project list, where every list already reads the places. LIVE: with the installation. (2) The owner removes a group with one more form of change on the address that exists. The record is the one the agent already writes when it takes a group back, now with the mark of the owner. LIVE: with the installation, for the owner only. (3) One function hands the last complete reading to whoever only draws. The first list of app chats after a change waits for its reading. LIVE: with the installation. (4) The check uses the last report of the other computer about what it can read. If a restart erased it, the check looks at the last version that computer reported directly. LIVE: with the installation.
3. **Left out:** (1) While the shared record does not rest, nothing changes. Making and naming a group has no Undo. The phone and Mac apps do not offer these changes yet. A sealed “New group” from before stays listed until the owner cancels it. (2) Undo stands only in the dialog, right after the tap. The agent cannot delete a group the owner made, named or filled. While the shared record does not rest, the page offers nothing. The phone and Mac apps do not offer it. (3) What is stored, who may see a chat, how a chat is placed, an act of the owner, the folding of quiet chats, and the apps. (4) Who may change a card, and every check of other records. After a restart of the receiving server an old version alone counts as unknown and closes the check until that computer reports again.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Your own groups and moves show in your chat list at once | group-you-arrange-your-chats.md | upgrades/side-effects/you-arrange-your-chats.eli16.md |
| You can delete a group without deleting a conversation | group-you-arrange-your-chats.md | upgrades/side-effects/you-arrange-your-chats.eli16.md |
| The chat list keeps its projects while their record changes | group-you-arrange-your-chats.md | upgrades/side-effects/you-arrange-your-chats.eli16.md |
| An agent can take back its own card while another computer sleeps | group-you-arrange-your-chats.md | upgrades/side-effects/you-arrange-your-chats.eli16.md |

`conversation-effort-actions.js` ends a refused change cleanly with S2477 and gets the dialog for deleting from S2490. `conversations-model.js` words a canceled change with S2477 and reads where the chats of a deleted group will be with S2490. `ChatPlacements.ts` keeps the acts of the owner from S2477 and the removal by the owner from S2490. `ChiefOfStaffStore.ts` stores both kinds of records. `chat-placements.md` tells the agent about both. `ConversationGraphDefaultSurface.ts` takes the changes of S2477 and the removal of S2490. `chatMovePlaces.ts` names the places for a move and for a removal. `ownerPlacesAtRest.ts` lets both through only while the shared record rests. `chief-of-staff-store-lifecycle.test.ts` gets cases of both. `conversation-graph-surface-alive.test.ts` gets cases of both. `chat-move-places.test.ts` gets cases of both. `chat-placements.test.ts` gets cases of both. `console-conversations-v2-dom.test.ts` gets cases of both. `routes.ts` gets the reason of the agent for a new group from S2490, and S2274 changes the comment at the check for taking back a card, at another place. S2490 stands on S2477. The joined run tests them together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each is about what the owner sees of their chats and cards, and apart from the two for groups only one file is shared, at different places, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** S2490 is written on top of S2477 and was tested with it. S2578 changes only how a chat list is drawn, and S2274 only how the agent takes back its own card.
- **Which setting removes it?** For the groups and moves a revert is enough. For deleting a group a revert is enough. For the chat list a revert is enough. For taking back a card a revert is enough.

## Side-effects questions

1. **Over-block:** If the agent places a chat later that the owner has placed, the choice of the owner stands, also when the placing of the agent would fit better. A new group by the agent with two of the same chats is refused until it gives one sentence as a reason. The first list after a change can take a moment longer, because it waits for the places. A computer that reported that it cannot read the change keeps the check closed for up to seven days.
2. **Under-block:** If two machines give a group two names, the later one stands and nobody is told. Nothing checks whether that sentence is true, and it is not stored. If the places cannot be read for a minute, the list still says that they are unknown. A computer without the reader can return after more than seven days and exchange records before it updates.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** Only the owner makes and names groups with these buttons, and the agent cannot take such a change back. Only the owner can delete a group they made, named or filled; the agent gets no new right. Who may see a chat stays as it was; a decision about a chat never uses the kept reading. An agent may still change only its own card, and never one the owner has decided. See docs/signal-vs-authority.md.
5. **Interactions:** S2490 is written on top of S2477 and was tested with it. S2578 changes only how a chat list is drawn, and S2274 only how the agent takes back its own card. It writes into the project list that every list of conversations already reads. It stands on the change for groups and moves of the owner and uses the same list and the same buttons. A chat that was just moved already stands in its new place in the kept reading. It reads the same report the computers already send each other.
6. **External surfaces:** A group or move of the owner shows on the Conversations page at once; The page of a group offers Delete group under More; The chat list keeps every chat under its project; On the Work Board an agent can take back its own card while a computer sleeps.
7. **Multi-machine posture:** The list is shared by the machines; a change on one shows on the others, and the later of two names stands. The removal is a record in the list the machines share, so the group is gone on each of them; Undo works from another machine too. Each computer keeps its own last reading of the shared record. The check asks for the last report of each other active computer; one that never reported keeps it closed.
8. **Rollback cost:** revert the commit, or one member's files. After a revert the records stay in the store; the version before shows no group the owner made, and a chat in such a group stands in no place. Moves under a project stay. After a revert the version before treats the removal like one of the agent, so a group the owner made, named or filled shows again. No conversation was moved or deleted. After a revert a list can come without projects again right after a change; nothing is stored. After a revert a sleeping computer blocks the change of a card again; no record has to be changed.

## Framework generality

The page and the list work the same with every agent program. Deleting a group works the same with every agent program. The chat list reads the places the same way for every agent program. Cards are taken back the same way with every agent program.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the fourteen planned cases of the five test files fail. With it all 20,382 cases of the 236 named files pass on a Mac; twelve more are switched off on the main line itself.
- Without the change exactly the eight planned cases of the five test files fail. With it all 20,397 cases of the 237 named files pass; twelve more are switched off on the main line itself.
- Without the change exactly the five planned cases of the three test files fail; three more need a function that is new with it. With it all 3,727 cases of the 225 named files pass; ten more are switched off on the main line itself.
- Without the change exactly the four planned cases of the two test files fail. With it all 20,712 cases of the 196 named files pass, none skipped.

## 6b. Operator-surface quality

The Conversations page shows a new group and a move at once. The page of a group has one more button and one dialog. No page for the chat list gets new words or buttons. The Work Board gets no new control.

## 6c. Delight the user

The owner puts chats where they belong, and the lists and the board show what is true.

The pictures come from a real browser with invented content.

The Conversations page after making a group, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/owner-changes-at-once/before-made-390.png
- After: upgrades/side-effects/shots/owner-changes-at-once/after-made-390.png

- Before: upgrades/side-effects/shots/owner-changes-at-once/before-made-1280.png
- After: upgrades/side-effects/shots/owner-changes-at-once/after-made-1280.png

A move that was saved before the change, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/owner-changes-at-once/before-moved-390.png
- After: upgrades/side-effects/shots/owner-changes-at-once/after-moved-390.png

- Before: upgrades/side-effects/shots/owner-changes-at-once/before-moved-1280.png
- After: upgrades/side-effects/shots/owner-changes-at-once/after-moved-1280.png

The page of a group with More open, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/delete-a-group/before-page-390.png
- After: upgrades/side-effects/shots/delete-a-group/after-page-390.png

- Before: upgrades/side-effects/shots/delete-a-group/before-page-1280.png
- After: upgrades/side-effects/shots/delete-a-group/after-page-1280.png

The dialog before the tap and right after it, each beside the page without the change, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/delete-a-group/before-page-390.png
- After: upgrades/side-effects/shots/delete-a-group/after-ask-390.png

- Before: upgrades/side-effects/shots/delete-a-group/before-page-1280.png
- After: upgrades/side-effects/shots/delete-a-group/after-ask-1280.png

- Before: upgrades/side-effects/shots/delete-a-group/before-page-390.png
- After: upgrades/side-effects/shots/delete-a-group/after-gone-390.png

- Before: upgrades/side-effects/shots/delete-a-group/before-page-1280.png
- After: upgrades/side-effects/shots/delete-a-group/after-gone-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or retry is added by any of the four. The groups and moves get no timer and no retry of their own. Deleting a group gets no timer and no retry of its own. The chat list gets no new timer and no retry. The check of the reader runs only when an agent changes its own card; no new timer.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - Your own groups and moves show in your chat list at once: 2026-12-30 #5711 "Chats that belong together stand in a group without being a project"; 2026-12-29 #5632 "A project that belongs to a larger one stands under it"; 2026-12-29 #5644 "Chats can be placed while one computer is still older".
  - You can delete a group without deleting a conversation: 2026-12-30 #5711 "Conversations lists the chats without waiting for every machine"; 2026-12-30 #5711 "Chats that belong together stand in a group without being a project"; 2026-12-30 #5711 "A new chat can be placed under a group".
  - The chat list keeps its projects while their record changes: 2026-12-30 #5711 "A new chat can be placed under a group"; 2026-12-28 #5626 "The tree of conversations is complete at any size"; 2026-12-29 #5651 "The first page of the app brings more chats of your projects".
  - An agent can take back its own card while another computer sleeps: Earlier landed changes: none near. Words searched: sleeps, erased, computer, card, withdraw, support, pairing, establish.
- **Differs:** The project list and its places were there; the changes of the owner now go straight into it. The record of a removal existed for the agent; now the owner can write it too. The complete reading was thrown away at every change; now a list may still draw from it. The report of the other computer existed; only its age counted before.

## Constitution check

Checked for each change by 30 December 2026 (one check for the groups and moves; two checks for deleting a group; one check for the chat list; one check for the reader of cards), every run completed; every point is answered in the member's record: One completed check for the groups and moves, its possible points answered in its record, Two completed checks for deleting a group, the second after a change from the first, their possible points answered in its record, One completed check for the chat list with two possible points, both answered in its record, One completed check for the reader of cards with one question about the age of a report, answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/owner-changes-at-once/before-made-390.png, upgrades/side-effects/shots/owner-changes-at-once/after-made-390.png, upgrades/side-effects/shots/owner-changes-at-once/before-made-1280.png, upgrades/side-effects/shots/owner-changes-at-once/after-made-1280.png, upgrades/side-effects/shots/owner-changes-at-once/before-moved-390.png, upgrades/side-effects/shots/owner-changes-at-once/after-moved-390.png, upgrades/side-effects/shots/owner-changes-at-once/before-moved-1280.png, upgrades/side-effects/shots/owner-changes-at-once/after-moved-1280.png, upgrades/side-effects/shots/delete-a-group/before-page-390.png, upgrades/side-effects/shots/delete-a-group/before-page-1280.png, upgrades/side-effects/shots/delete-a-group/after-page-390.png, upgrades/side-effects/shots/delete-a-group/after-page-1280.png, upgrades/side-effects/shots/delete-a-group/after-ask-390.png, upgrades/side-effects/shots/delete-a-group/after-ask-1280.png, upgrades/side-effects/shots/delete-a-group/after-gone-390.png, upgrades/side-effects/shots/delete-a-group/after-gone-1280.png. Before, the page says "No groups yet." and below, under the saved changes, "New group · saved, but not shown as a group yet." Now the group "Boat trip" stands in the list right below the button that makes one. A move saved earlier reads "Saved move" instead of "Pending move", and its button "Refresh saved changes". All names are invented. Before, More on the page of the group "Boat trip" offers only "Rename group". Now "Delete group" stands beside it. The dialog says "Only the group goes. No conversation is deleted." and then how many conversations will be on their own and how many still under another one. After the tap it says "Group deleted. Its conversations stay." with Undo and Done. All names are invented.

## Member: Your own groups and moves show in your chat list at once

- **Harm:** While the record shared by all machines rests, a group the owner made was saved but never shown, and no conversation could be put into a group. A move was kept as a sealed file that waits for a record that does not open. Found in the code on 29 December 2026.
- **Smallest change:** While the shared record rests, Move, Undo, New group and the name of a group are written straight into the project list, where every list already reads the places.
- **Left out on purpose:** While the shared record does not rest, nothing changes. Deleting a group is a change of its own. Making and naming a group has no Undo. Undo of a move gives back the place that stands without it: if a placing by the agent arrives later from a machine that was off, that one is given back, not the one seen before the move. If two machines give a group two names, the later one stands. The phone and Mac apps do not offer these changes yet. A sealed “New group” from before stays listed until the owner cancels it, and is not turned into a group. The agent cannot take back a group of the owner even when the owner tells it to; the owner does that on the page. A change that lets the agent do it on the owner’s own word follows. Fourteen cases fail on the code before the change, exactly the ones that were planned. Eight fail on their assertion; they are the proof. Six cannot run without the change; no proof of the old fault: they call functions that are new.

### Summary of the change

src/server/ownerPlacesAtRest.ts is new: it takes the owner’s Move, Undo, New group and name while the shared record rests and hands them to src/core/ChatPlacements.ts. src/core/ChiefOfStaffStore.ts keeps the owner’s mark and lets it win. src/core/ReplicatedPeerStreamReader.ts gives all records of places and groups of the other machines, not only the newest, so that Undo finds what stood before. src/server/chatMovePlaces.ts offers groups as places.

### Decision-point inventory

One is moved: which place a chat has after the owner’s own change. The code decides by facts it can read: who made the record, whether a newer one of the owner exists, loops, and the right to see the chat. No text is interpreted.

### 1. Over-block

Undo is refused once something newer decided the place, or if the earlier place would close a circle.

### 2. Under-block

An agent’s placing that arrives late from a machine that was off becomes the place Undo gives back.

### 3. Level-of-abstraction fit

Simplest sound route: The project list, because every list reads places from it and it already reaches every machine. A second store for the owner’s changes would need its own exchange.

### Framework generality

The change is in the server and the dashboard. It does not depend on the agent framework.

### 4. Signal and authority

Only the owner with the full right to correct can make these changes, and that right is asked again right before the write. The agent’s right gets smaller: it cannot take back a group of the owner. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

Placing by the agent stays as it is and never writes over the owner’s place. Sealed moves from before are read as before, are not made twice, and leave the list once a newer move stands.

### 6. External surfaces

The Conversations page on the web. The addresses stay, and the answers keep their form. A few words change from “pending” to “saved” while the record rests, and an empty group gets one sentence.

### 6b. Operator-surface quality

The owner does the same as before: Create group, Move, Undo. The result now stands in the list instead of on a card that waits. An empty group says what to do next: “No conversation is in this group yet. Open one and choose Move to put it here.”

### 6c. Delight the user

Eight pictures with invented names, at 390 and 1280 pixels. The first four show the page after a group was made: before, a card said that the group is saved, but not shown; now “Boat trip” stands in the list. The other four show a move that was saved before this change: its card now says “Saved move” and no longer “Pending move”.

1. Clear visual hierarchy: title, search and the groups lead; a saved change stands on its own card below them.
2. One obvious next action: the new group is one tap away.
3. Calm spacing and type: the list and the card use the forms the page already has.
4. No internal ids or raw formatting: plain words only.
5. At 390 pixels everything fits the width.

- Before: upgrades/side-effects/shots/owner-changes-at-once/before-made-390.png

![Before: the page after a group was made, invented names. Phone](shots/owner-changes-at-once/before-made-390.png)

- Before: upgrades/side-effects/shots/owner-changes-at-once/before-made-1280.png

![Before: the page after a group was made, invented names. Computer](shots/owner-changes-at-once/before-made-1280.png)

- After: upgrades/side-effects/shots/owner-changes-at-once/after-made-390.png

![After: the page after a group was made, invented names. Phone](shots/owner-changes-at-once/after-made-390.png)

- After: upgrades/side-effects/shots/owner-changes-at-once/after-made-1280.png

![After: the page after a group was made, invented names. Computer](shots/owner-changes-at-once/after-made-1280.png)

- Before: upgrades/side-effects/shots/owner-changes-at-once/before-moved-390.png

![Before: a move saved earlier, invented names. Phone](shots/owner-changes-at-once/before-moved-390.png)

- Before: upgrades/side-effects/shots/owner-changes-at-once/before-moved-1280.png

![Before: a move saved earlier, invented names. Computer](shots/owner-changes-at-once/before-moved-1280.png)

- After: upgrades/side-effects/shots/owner-changes-at-once/after-moved-390.png

![After: a move saved earlier, invented names. Phone](shots/owner-changes-at-once/after-moved-390.png)

- After: upgrades/side-effects/shots/owner-changes-at-once/after-moved-1280.png

![After: a move saved earlier, invented names. Computer](shots/owner-changes-at-once/after-moved-1280.png)

### 7. Multi-machine posture

The owner’s change is written on the machine that answers the page, also when another machine leads. It goes to the others with the project list. There the owner’s record wins over the agent’s, whatever the times say. This was tried with two invented machines in tests, not yet between two real ones. A machine with an older version shows no group the owner made, and shows a chat that was put into a group in no place.

### 8. Rollback cost

Revert the commit. The records stay in the store. The version before this one shows no group the owner made and shows a chat that was put into a group in no place; moves under a project stay.

### Conclusion

The owner’s own changes no longer wait for a record that rests. To be looked at after the installation: on the installed page and with an invented owner, make a group, put a chat into it and take that back.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or repeat is added. The same request sent twice is written once.

### Evidence pointers

tests/unit/chat-placements.test.ts, tests/unit/console-conversations-v2-dom.test.ts, tests/integration/chat-move-places.test.ts, tests/e2e/chief-of-staff-store-lifecycle.test.ts, tests/e2e/conversation-graph-surface-alive.test.ts. To be looked at after the installation: on the installed page and with an invented owner, make a group, put a chat into it and take that back.

### Seen before

- **Searched:** the store of the project list, the placing of chats by the agent, the groups of that list, the sealed files of the shared record, the page and its dialogs.
- **Found:** the project list already holds places and groups, reaches every machine and lets the choice of the owner win. The owner’s own changes were the only ones that did not go there.
- **Reused:** the records, the exchange between machines, the check of what a person may see, the dialogs of the page and the form of the answers.
- **What was asked for:** the place the owner chooses always wins, also over a placing by the agent that arrives late from a machine that was off.

### Constitution check

Checked once on 30 December 2026 against 113 standards. Five possible violations were named.

- **The change is written on the machine that answers, also when another one leads (Ownership-Gated Side Effects).** True, and meant. The record says where a chat belongs in the owner's list; it does not touch the chat or who runs it. The right of the owner is asked again right before the write, and of two records of the owner the later one stands on every machine.
- **A machine with an older version shows less (Rule 31).** True until that machine is updated. It keeps the full record and shows it right after its update. The limit is named under “Multi-machine posture”.
- **A sealed “New group” from before stays listed (Rule 46).** It has an end: the owner can cancel it on its card, and can make the group again in two taps. It was never shown, so nobody misses one. The limit is named under “Left out”.
- **The agent never writes over the owner's place (Judgment Within Floors).** For places this rule stands already and is not changed here. New is that the agent cannot take back a group of the owner. It protects what a person decided by hand, and the owner can do the same on the page. The case in which the owner tells the agent to do it is named under “Left out”, and a change for it follows. Until then the agent gives the owner the direct link to the page of the group.
- **The look at the installed page (Live-User-Channel Proof Before Done).** The change counts as built, not as done. The look on the installed page, with an invented owner, is tracked and planned for 10 January 2027 at the latest.

### Second-pass review

**Reviewer:** Claude Builder Four, who did not write the change. Read on 29 December 2026, and compared again on 30 December 2026 on the release this change is built on: every own line is the same.
**Verdict:** PASS on the code

By reading; the reader ran nothing. The first reading found that a move taken back on one machine could show no place on another, instead of the place that stood before. The server now reads all records of places and groups of the other machines, not only the newest. A title written by the agent no longer shows for a group in which a chat is hidden from the viewer. An agent's removal does not count while a chat the owner put in stands in the group.

One limit was asked for and is in this paper: an agent's placing that arrives late from a machine that was off becomes the place that Undo gives back.

Fourteen cases fail on the code before the change, exactly the ones that were planned. Eight fail on their assertion; they are the proof. Six cannot run without the change; no proof of the old fault. The reader ran none of them.

The eight pictures were **opened by the reviewer** on 30 December 2026: before-made-390.png, before-made-1280.png, before-moved-390.png, before-moved-1280.png, after-made-390.png, after-made-1280.png, after-moved-390.png, after-moved-1280.png. Before, the page says 'No groups yet', and the new group stands only under the saved changes; at 390 the card says 'New group · saved, but not shown as a group yet.', at 1280 the picture ends just above that sentence. After, 'Boat trip' stands in the list and the card is gone. For the earlier move only the words change: 'Pending move' becomes 'Saved move', and 'Refresh pending changes' becomes 'Refresh saved changes'. Nothing is cut off at the side or laid over anything.

Tier 1. Runtime file: src/core/ChatPlacements.ts, src/core/ChiefOfStaffStore.ts, src/core/ReplicatedPeerStreamReader.ts, src/server/ownerPlacesAtRest.ts, src/server/chatMovePlaces.ts, src/server/chatPlacementServer.ts, src/server/ConversationGraphDefaultSurface.ts, src/server/AgentServer.ts, src/commands/server.ts, src/data/awareness/chat-placements.md, dashboard/console/conversations.js, dashboard/console/conversations-model.js, dashboard/console/conversation-pending.js, dashboard/console/conversation-corrections.js, dashboard/console/conversation-effort-actions.js. Test file: tests/unit/chat-placements.test.ts, tests/unit/console-conversations-v2-dom.test.ts, tests/integration/chat-move-places.test.ts, tests/e2e/chief-of-staff-store-lifecycle.test.ts, tests/e2e/conversation-graph-surface-alive.test.ts.

- **Harm removed.** While the record shared by all machines rests, a group the owner made was saved but never shown, and no conversation could be put into a group. A move was kept as a sealed file that waits for a record that does not open. Found in the code on 29 December 2026.
- **Smallest change.** While the shared record rests, Move, Undo, New group and the name of a group are written straight into the project list, where every list already reads the places.
- **Left out on purpose.** While the shared record does not rest, nothing changes. Deleting a group is a change of its own. Making and naming a group has no Undo. Undo of a move gives back the place that stands without it: if a placing by the agent arrives later from a machine that was off, that one is given back, not the one seen before the move. If two machines give a group two names, the later one stands. The phone and Mac apps do not offer these changes yet. A sealed “New group” from before stays listed until the owner cancels it, and is not turned into a group. The agent cannot take back a group of the owner even when the owner tells it to; the owner does that on the page. A change that lets the agent do it on the owner’s own word follows. Fourteen cases fail on the code before the change, exactly the ones that were planned. Eight fail on their assertion; they are the proof. Six cannot run without the change; no proof of the old fault: they call functions that are new.
- **Over-block and under-block.** A chat that a group is made of cannot leave that group for another one or for no place; it can still go under a project. The agent can no longer take back a group that the owner made, named or filled. That is meant.
- **Failure.** If the project list cannot be read or written, the change is refused and nothing is saved; the page says so. The same request sent twice counts once.
- **Does the server wait?** No. The change is one short record in a list the server already keeps. Sealed files are opened only if there are some.
- **Layer and authority.** Only the owner with the full right to correct can make these changes, and that right is asked again right before the write. The agent’s right gets smaller: it cannot take back a group of the owner. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The owner’s change is written on the machine that answers the page, also when another machine leads. It goes to the others with the project list. There the owner’s record wins over the agent’s, whatever the times say. This was tried with two invented machines in tests, not yet between two real ones. A machine with an older version shows no group the owner made, and shows a chat that was put into a group in no place.
- **External surfaces.** The Conversations page on the web. The addresses stay, and the answers keep their form. A few words change from “pending” to “saved” while the record rests, and an empty group gets one sentence.
- **Rollback.** Revert the commit. The records stay in the store. The version before this one shows no group the owner made and shows a chat that was put into a group in no place; moves under a project stay.
- LIVE: on with the installation, wherever the shared record rests. On a machine where it does not rest nothing changes

### Seen before

- **Searched:** the store of the project list, the placing of chats by the agent, the groups of that list, the sealed files of the shared record, the page and its dialogs.
- **Found:** the project list already holds places and groups, reaches every machine and lets the choice of the owner win. The owner’s own changes were the only ones that did not go there.
- **Reused:** the records, the exchange between machines, the check of what a person may see, the dialogs of the page and the form of the answers.
- **What was asked for:** the place the owner chooses always wins, also over a placing by the agent that arrives late from a machine that was off.

### Constitution check

Checked once on 30 December 2026 against 113 standards. Five possible violations were named.

- **The change is written on the machine that answers, also when another one leads (Ownership-Gated Side Effects).** True, and meant. The record says where a chat belongs in the owner's list; it does not touch the chat or who runs it. The right of the owner is asked again right before the write, and of two records of the owner the later one stands on every machine.
- **A machine with an older version shows less (Rule 31).** True until that machine is updated. It keeps the full record and shows it right after its update. The limit is named under “Multi-machine posture”.
- **A sealed “New group” from before stays listed (Rule 46).** It has an end: the owner can cancel it on its card, and can make the group again in two taps. It was never shown, so nobody misses one. The limit is named under “Left out”.
- **The agent never writes over the owner's place (Judgment Within Floors).** For places this rule stands already and is not changed here. New is that the agent cannot take back a group of the owner. It protects what a person decided by hand, and the owner can do the same on the page. The case in which the owner tells the agent to do it is named under “Left out”, and a change for it follows. Until then the agent gives the owner the direct link to the page of the group.
- **The look at the installed page (Live-User-Channel Proof Before Done).** The change counts as built, not as done. The look on the installed page, with an invented owner, is tracked and planned for 10 January 2027 at the latest.

### Framework generality

The change is in the server and the dashboard. It does not depend on the agent framework.

## Member: You can delete a group without deleting a conversation

- **Harm:** A group could be made and named on the page, but not taken away again. A group made by mistake stayed in the list. Seen in the code on 29 December 2026: the page of a group offered only its name.
- **Smallest change:** One more form of change on the address that exists: the owner removes a group. The record is the one the agent already writes when it takes a group back, now with the owner’s mark.
- **Left out on purpose:** Undo stands only in the dialog, right after the tap. An older version that leads may make a new group of the same chats meanwhile; that one then stays. A new group by the agent with two of the same chats is refused without a reason; with one sentence as a reason the agent can make it. The sentence is not stored, and nothing checks whether it is true. A removal by the agent that arrives only after the Undo still counts, unless a chat the owner put in stands in the group. The agent cannot delete a group the owner made, named or filled, also not when the owner tells it to; the owner does that on the page. While the shared record does not rest, the page offers nothing. The phone and Mac apps do not offer it. Eight cases fail on the code before the change, exactly the ones that were planned. All eight fail on their assertion; they are the proof. Every case can run without the change.

### Summary of the change

src/server/ownerPlacesAtRest.ts takes one more change, the removal of a group. src/server/chatMovePlaces.ts says where the chats will be, from what this viewer sees. src/core/ChatPlacements.ts and src/core/ChiefOfStaffStore.ts keep the owner’s mark on a removal, let it win and ask the agent for a reason before a new group with the same chats. src/server/routes.ts takes that reason. The page gets the button and the dialog.

### Decision-point inventory

One is added: whether a new group of the agent is the one the owner removed. The code only notices that it may be, by the chats, and asks. The agent decides, because it knows whether the owner asked for it.

### 1. Over-block

Without a reason, a new group of the agent with two chats of a removed one is refused, also for a different purpose.

### 2. Under-block

A leading machine with an older version does not ask and may make such a group; it then stays until the owner deletes it.

### 3. Level-of-abstraction fit

Simplest sound route: The store of the project list, because it already holds the group and its removal.

### Framework generality

The change is in the server and the dashboard. It does not depend on the agent framework.

### 4. Signal and authority

Only the owner with the full right to correct can remove a group, and that right is asked again right before the write. The agent cannot undo it. With a reason it can make a new group of the same chats; a chat that may not be seen stays refused then too. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

Whether a new group is the removed one again is judged by the agent, with the conversation before it. The code only asks for the reason. No model call is added.

### 5. Interactions

The chats keep their places. Undo is refused, and nothing is written, when a newer record of the owner decided the group, when no group would stand, or when one of its chats is in another group by now.

### 6. External surfaces

The page of a group on the web: one button, one dialog. The address stays and takes one more form of change. The answer for a group carries one more field, where its conversations will be.

### 6b. Operator-surface quality

The button stands under More, next to “Rename group”, so nobody hits it by accident. The dialog says in plain sentences what goes, what stays and where. One tap confirms, and Undo is the next button.

### 6c. Delight the user

Eight pictures with invented names, at 390 and 1280 pixels: the page of a group before and after the change, the dialog before the tap, and the dialog after it with Undo.

1. Clear visual hierarchy: the dialog leads with “Only the group goes. No conversation is deleted.”
2. One obvious next action: “Delete group” before the tap, “Undo” and “Done” after it.
3. Calm spacing and type: the dialog uses the forms the page already has.
4. No internal ids or raw formatting: plain words only.
5. At 390 pixels everything fits the width.

- Before: upgrades/side-effects/shots/delete-a-group/before-page-390.png

![Before: the page of a group, invented names. Phone](shots/delete-a-group/before-page-390.png)

- Before: upgrades/side-effects/shots/delete-a-group/before-page-1280.png

![Before: the page of a group, invented names. Computer](shots/delete-a-group/before-page-1280.png)

- After: upgrades/side-effects/shots/delete-a-group/after-page-390.png

![After: the page of a group, invented names. Phone](shots/delete-a-group/after-page-390.png)

- After: upgrades/side-effects/shots/delete-a-group/after-page-1280.png

![After: the page of a group, invented names. Computer](shots/delete-a-group/after-page-1280.png)

![The dialog on that page, the question before the tap, invented names. Phone](shots/delete-a-group/after-ask-390.png)

![The dialog on that page, the question before the tap, invented names. Computer](shots/delete-a-group/after-ask-1280.png)

![The dialog on that page, after the tap, with Undo, invented names. Phone](shots/delete-a-group/after-gone-390.png)

![The dialog on that page, after the tap, with Undo, invented names. Computer](shots/delete-a-group/after-gone-1280.png)

### 7. Multi-machine posture

The removal goes to the other machines with the project list and wins there over every record of the agent, also a late one. A machine with an older version does not know the owner’s mark: it goes on showing a group the owner made, named or filled, until it is updated. This was read in the code, not tried.

### 8. Rollback cost

Revert the commit. No conversation has been moved or deleted. The version before this one treats the removal like one of the agent: a group the owner made, named or filled shows again.

### Conclusion

A group can be taken away by the person who sees it, without losing a conversation. To be looked at after the installation: on the installed page and with an invented owner, delete a group, find its chats and take the removal back.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or repeat is added. The same removal sent twice is written once.

### Evidence pointers

tests/unit/chat-placements.test.ts, tests/unit/console-conversations-v2-dom.test.ts, tests/integration/chat-move-places.test.ts, tests/e2e/chief-of-staff-store-lifecycle.test.ts, tests/e2e/conversation-graph-surface-alive.test.ts. To be looked at after the installation: on the installed page and with an invented owner, delete a group, find its chats and take the removal back.

### Seen before

- **Searched:** the record of a group in the project list, its removal by the agent, the page of a group and its dialogs.
- **Found:** the store already knows a removed group, and the agent can already take one back. Only the owner had no way to do it.
- **Reused:** the record of the removal, the address and the dialog for changes, the owner’s mark and Undo from the change before this one.
- **What was asked for:** the page says before the tap where each conversation will be found, and no conversation is deleted.

### Constitution check

Checked twice on 30 December 2026 against 113 standards, the second time after a change that came from the first. Six possible violations were named the second time.

- **Two shared chats stop a new group (Rule 57).** Changed after the first check. The chats alone cannot tell whether the owner asked for the group or it serves another purpose. Without a reason such a group is still refused, so that a deleted group does not come back unnoticed. With one sentence that says why, it is made. The agent decides, not the number of chats.
- **The reason is not checked (Rule 26).** True. It is a question to the agent and no proof. What must hold without trust is checked apart from it: a hidden chat, a project, a place the owner chose and another group refuse as before.
- **The agent cannot delete a group of the owner, also not when told to (Rules 103 and 120).** True, and it comes from the change before this one. Until a change for it follows, the agent gives the owner the direct link to the page of the group.
- **An older version that leads may make the group again (Rule 31).** Possible only while machines run different versions. The owner can delete such a group again on the page. The limit is named under “Left out”.
- **No ladder of trial steps (Rule 72).** The change adds one button for the owner. Nothing runs by itself, no conversation is deleted, and Undo stands in the same dialog, so there is nothing to try out step by step.
- **The look at the installed page (Live-User-Channel Proof Before Done), named the first time.** The change counts as built, not as done. The look on the installed page, with an invented owner, is tracked and planned for 10 January 2027 at the latest.

### Second-pass review

**Reviewer:** Claude Builder Four read the code and Identity and Security read who may see and do what, both on 29 December 2026. Neither wrote the change. On 30 December 2026 Claude Builder Four compared it again on the release it is built on: every own line is the same.
**Verdict:** PASS from both

By reading; neither ran anything. The first reading of the code found a fault in Undo, and it is repaired: Undo brings back what stands without the removal, also when the agent wrote a newer record meanwhile, and it writes nothing when no group would stand.

Identity and Security confirmed that only the owner can remove a group, that a project is never removed this way, and that a hidden group and an unknown one get the same answer. A chat that may not be seen is neither counted nor hinted at. On 30 December 2026 they read the part that was added: a reason lifts only the question about a removed group, and a hidden chat stays refused with one too.

Eight cases fail on the code before the change, exactly the ones that were planned. All eight fail on their assertion; they are the proof. Every case can run without the change. The reader ran none of them.

The eight pictures were **opened by the reviewer** on 30 December 2026: before-page-390.png, before-page-1280.png, after-page-390.png, after-page-1280.png, after-ask-390.png, after-ask-1280.png, after-gone-390.png, after-gone-1280.png. Before, More offers only 'Rename group'. After, 'Delete group' stands beside it. The dialog says 'Only the group goes. No conversation is deleted.' and then where the conversations will be, one on its own and two under 'Tide table'; that adds up to the three on the page. After the tap it says 'Group deleted. Its conversations stay.' with Undo and Done. Nothing is cut off or laid over anything.

Tier 1. Runtime file: src/core/ChatPlacements.ts, src/core/ChiefOfStaffStore.ts, src/server/ownerPlacesAtRest.ts, src/server/chatMovePlaces.ts, src/server/ConversationGraphDefaultSurface.ts, src/data/awareness/chat-placements.md, dashboard/console/conversation-effort-actions.js, dashboard/console/conversations-model.js, src/server/routes.ts. Test file: tests/unit/chat-placements.test.ts, tests/unit/console-conversations-v2-dom.test.ts, tests/integration/chat-move-places.test.ts, tests/e2e/chief-of-staff-store-lifecycle.test.ts, tests/e2e/conversation-graph-surface-alive.test.ts.

- **Harm removed.** A group could be made and named on the page, but not taken away again. A group made by mistake stayed in the list. Seen in the code on 29 December 2026: the page of a group offered only its name.
- **Smallest change.** One more form of change on the address that exists: the owner removes a group. The record is the one the agent already writes when it takes a group back, now with the owner’s mark.
- **Left out on purpose.** Undo stands only in the dialog, right after the tap. An older version that leads may make a new group of the same chats meanwhile; that one then stays. A new group by the agent with two of the same chats is refused without a reason; with one sentence as a reason the agent can make it. The sentence is not stored, and nothing checks whether it is true. A removal by the agent that arrives only after the Undo still counts, unless a chat the owner put in stands in the group. The agent cannot delete a group the owner made, named or filled, also not when the owner tells it to; the owner does that on the page. While the shared record does not rest, the page offers nothing. The phone and Mac apps do not offer it. Eight cases fail on the code before the change, exactly the ones that were planned. All eight fail on their assertion; they are the proof. Every case can run without the change.
- **Over-block and under-block.** Without a reason, a new group of the agent is refused when it holds two chats of a group the owner removed, or is made of the same chat. With one sentence that says why, it is made. One chat of it may go into another group at once.
- **Failure.** If the project list cannot be read or written, nothing is removed and the page says so. An unknown group and one that may not be seen get the same answer.
- **Does the server wait?** No. The removal is one short record, and the sentences before the tap come from the list the page has already asked for.
- **Layer and authority.** Only the owner with the full right to correct can remove a group, and that right is asked again right before the write. The agent cannot undo it. With a reason it can make a new group of the same chats; a chat that may not be seen stays refused then too. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The removal goes to the other machines with the project list and wins there over every record of the agent, also a late one. A machine with an older version does not know the owner’s mark: it goes on showing a group the owner made, named or filled, until it is updated. This was read in the code, not tried.
- **External surfaces.** The page of a group on the web: one button, one dialog. The address stays and takes one more form of change. The answer for a group carries one more field, where its conversations will be.
- **Rollback.** Revert the commit. No conversation has been moved or deleted. The version before this one treats the removal like one of the agent: a group the owner made, named or filled shows again.
- LIVE: on with the installation, wherever the shared record rests. On a machine where it does not rest the button is not offered

### Seen before

- **Searched:** the record of a group in the project list, its removal by the agent, the page of a group and its dialogs.
- **Found:** the store already knows a removed group, and the agent can already take one back. Only the owner had no way to do it.
- **Reused:** the record of the removal, the address and the dialog for changes, the owner’s mark and Undo from the change before this one.
- **What was asked for:** the page says before the tap where each conversation will be found, and no conversation is deleted.

### Constitution check

Checked twice on 30 December 2026 against 113 standards, the second time after a change that came from the first. Six possible violations were named the second time.

- **Two shared chats stop a new group (Rule 57).** Changed after the first check. The chats alone cannot tell whether the owner asked for the group or it serves another purpose. Without a reason such a group is still refused, so that a deleted group does not come back unnoticed. With one sentence that says why, it is made. The agent decides, not the number of chats.
- **The reason is not checked (Rule 26).** True. It is a question to the agent and no proof. What must hold without trust is checked apart from it: a hidden chat, a project, a place the owner chose and another group refuse as before.
- **The agent cannot delete a group of the owner, also not when told to (Rules 103 and 120).** True, and it comes from the change before this one. Until a change for it follows, the agent gives the owner the direct link to the page of the group.
- **An older version that leads may make the group again (Rule 31).** Possible only while machines run different versions. The owner can delete such a group again on the page. The limit is named under “Left out”.
- **No ladder of trial steps (Rule 72).** The change adds one button for the owner. Nothing runs by itself, no conversation is deleted, and Undo stands in the same dialog, so there is nothing to try out step by step.
- **The look at the installed page (Live-User-Channel Proof Before Done), named the first time.** The change counts as built, not as done. The look on the installed page, with an invented owner, is tracked and planned for 10 January 2027 at the latest.

### Framework generality

The change is in the server and the dashboard. It does not depend on the agent framework.

## Member: The chat list keeps its projects while their record changes

- **Harm:** The server keeps one complete reading of where each chat belongs. Every change of the project record made that reading worthless until the next one was done. A chat list asked for in that moment came without a single project, and nothing in the answer said so. The apps draw a list as it comes, so chats stood outside their projects until the next refresh, and a phone does not refresh by itself.
- **Smallest change:** one function that hands the last complete reading to whoever only draws, and one change in the cache for app chats: the first list after a change waits for it, and it is computed from the reading that list holds.
- **Left out on purpose:** what is stored, who may see a chat, how a chat is created or placed, an act of the owner, the folding of quiet chats, and the apps.

### Summary of the change

CreationPlacementSnapshot.ts gets the function shown(). ChiefOfStaffLoop.ts gives it to the two readers that draw. appCreationHierarchy.ts lets the first list after a change wait for its own cache and computes it from the reading that list holds. The description says which answer is for drawing and which is for deciding.

### Decision-point inventory

Is the last complete reading young enough to be drawn? A clock and the result of the last read decide it. No judgment is made and no model is asked.

### 1. Over-block

When the record cannot be read for more than a minute, the list says that it cannot tell, as before, although the old places might still be right.

### 2. Under-block

A project that was closed in that moment still holds its chats for one more list.

### 3. Level-of-abstraction fit

Simplest sound route: the reading is held in one place for all readers, so the rule stands there. The list and the pages need no rule of their own.

### Framework generality

The list belongs to the server and is the same for every program a session runs in.

### 4. Signal and authority

No new authority. Rights are checked at the same places as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model call is added.

### 5. Interactions

A decision asks the strict reading as before. The folding of quiet chats asks for complete places and gets the kept ones, so it no longer opens for a moment either. Whether a reader may see a chat or its parent is asked at every request and never comes from the kept places.

### 6. External surfaces

The chat list in the apps and in the dashboard, and the project pages of the conversation tree.

### 7. Multi-machine posture

Each machine reads its own copy of the shared record. A change that comes from another machine is a change like any other and is covered the same way.

### 8. Rollback cost

Revert the commit. Nothing is stored, so nothing has to be undone.

### Conclusion

The change touches only what is drawn. Decisions, rights and stored records stay as they were. To be looked at after the installation: a session that did not write the change reads the list every few seconds across four changes of the project record. Every reading must hold the projects.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The kept places are replaced by the next complete reading, and they end by themselves after a minute or with a failed read.

### Evidence pointers

tests/unit/creation-placement-snapshot.test.ts, tests/unit/app-creation-hierarchy.test.ts, tests/e2e/mobile-native-conversations-alive.test.ts. To be looked at after the installation: a session that did not write the change reads the list every few seconds across four changes of the project record. Every reading must hold the projects.

### Seen before

- **Searched:** every reader of the complete places, the cache for the places of app chats, the open changes on these files, and the description of the feature.
- **Found:** two readers only draw, the list and the project pages. The owner's own act has a strict reader of its own. The cache for app chats was thrown away by every change as well, so the first repair alone would have moved the gap by one list.
- **No other change** repairs this.

### Constitution check

One completed run on the constitutional record on 30 December 2026 at 12:17 Pacific, 113 standards, 2 possible points, all answered here:

- **One minute as the end of the kept places (Judgment Within Floors):** the minute stops nobody and refuses nothing. It ends an improvement. While the record cannot be read again, the list keeps its places for that time, and afterwards it says that it cannot tell, exactly as it did at once before this change. A longer time would let a list show old places as if they were certain while the record is broken. The look at the list every few seconds is a task after the installation and not part of the program.
- **A clock decides what is drawn (Structure Decides Alone Only on an Exact Match):** the clock decides nothing about a chat, a project or a person. Creating a chat, placing it and every act of the owner ask the strict reading, which this change does not touch. The first test for drawing is an exact one: is the held reading the reading of these files? Only when it is not does the last complete one stand in, with the newest places in it, and a read that is tried and fails ends that at once.

### Second-pass review

**Reviewer:** Topic Management, a session that did not write the change, on 30 December 2026.

**Verdict:** PASS

1. The first version was read with source, tests and documents. One gap was found with the real classes: after a write that moved a chat, the first list still had no places for the app chats.
2. It is closed. The places of the app chats are now computed from the reading the list captured, and are kept under that version only. The end-to-end test holds an app chat beside the others.
3. The reviewer tried a write with and without a move, two lists at once, a second list during the wait of the first, an app chat moved itself, and a write during the wait. No list lost a place.
4. Only the two readers that draw get the kept places. The act of the owner still asks the strict reading, and who may see a parent is asked at each read.
5. The reviewer ran no test files. The test runs, the type check and the code rules are listed apart.
6. Ten cases of tests/unit/momentum-replay.test.ts skip themselves on both test machines, because they need a script from the home folder of one agent. They skip on the main branch as well, and this change does not touch them.
7. After this reading one thing was added: the section “Related work” of docs/specs/conversation-creation-context.md with its stamp. No line of code or test changed. The reader sees it with the package.

Tier 1. Runtime file: src/core/CreationPlacementSnapshot.ts, src/core/ChiefOfStaffLoop.ts, src/server/appCreationHierarchy.ts, docs/specs/conversation-creation-context.md, docs/specs/conversation-creation-context.eli16.md. Test file: tests/unit/creation-placement-snapshot.test.ts, tests/unit/app-creation-hierarchy.test.ts, tests/e2e/mobile-native-conversations-alive.test.ts.

- **Harm removed.** The server keeps one complete reading of where each chat belongs. Every change of the project record made that reading worthless until the next one was done. A chat list asked for in that moment came without a single project, and nothing in the answer said so. The apps draw a list as it comes, so chats stood outside their projects until the next refresh, and a phone does not refresh by itself.
- **Smallest change.** One function that hands the last complete reading to whoever only draws, and one change in the cache for app chats: the first list after a change waits for it, and it is computed from the reading that list holds.
- **Left out on purpose.** What is stored, who may see a chat, how a chat is created or placed, an act of the owner, the folding of quiet chats, and the apps.
- **Over-block and under-block.** The list shows places that are up to one minute old while newer records wait. Only moves are laid over them; a project confirmed in that moment appears with the next complete reading.
- **Failure.** A failed read ends the kept places at once. Every doubt after that leads to the old answer, which is unknown.
- **Does the server wait?** One list waits at most one second for a reading that has already started. When the time is up it is sent as it was before.
- **Layer and authority.** No new authority. Rights are checked at the same places as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads its own copy of the shared record. A change that comes from another machine is a change like any other and is covered the same way.
- **External surfaces.** The chat list in the apps and in the dashboard, and the project pages of the conversation tree.
- **Rollback.** Revert the commit. Nothing is stored, so nothing has to be undone.
- LIVE: on with the installation

### Seen before

- **Searched:** every reader of the complete places, the cache for the places of app chats, the open changes on these files, and the description of the feature.
- **Found:** two readers only draw, the list and the project pages. The owner's own act has a strict reader of its own. The cache for app chats was thrown away by every change as well, so the first repair alone would have moved the gap by one list.
- **No other change** repairs this.

### Constitution check

One completed run on the constitutional record on 30 December 2026 at 12:17 Pacific, 113 standards, 2 possible points, all answered here:

- **One minute as the end of the kept places (Judgment Within Floors):** the minute stops nobody and refuses nothing. It ends an improvement. While the record cannot be read again, the list keeps its places for that time, and afterwards it says that it cannot tell, exactly as it did at once before this change. A longer time would let a list show old places as if they were certain while the record is broken. The look at the list every few seconds is a task after the installation and not part of the program.
- **A clock decides what is drawn (Structure Decides Alone Only on an Exact Match):** the clock decides nothing about a chat, a project or a person. Creating a chat, placing it and every act of the owner ask the strict reading, which this change does not touch. The first test for drawing is an exact one: is the held reading the reading of these files? Only when it is not does the last complete one stand in, with the newest places in it, and a read that is tried and fails ends that at once.

### Framework generality

The list belongs to the server and is the same for every program a session runs in.

## Member: An agent can take back its own card while another computer sleeps

- **Harm:** An agent could not withdraw or restore its own card after another computer had slept for fifteen minutes, even when that computer could read the change.
- **Smallest change:** Use the last capability report. If a restart erased it, check the last directly reported version for the current pairing.
- **Left out on purpose:** The rules about who may change a card and all checks for other records stay the same. A computer without the reader can return after more than seven days and exchange records before it updates. After the receiving server restarts, an old version alone counts as unknown and closes the check until that computer reports again.

### Summary of the change

An agent can take back or restore its own Work Board card while another computer that supports the change is asleep.

### Decision-point inventory

- Use the last capability report. If a restart erased it, check the last directly reported version for the current pairing.
- A version from another pairing cannot establish support. An actual report always takes priority over the version.
- If the list cannot be read or the evidence is missing, the card stays as it was.

### 1. Over-block

A computer without the reader can return after more than seven days and exchange records before it updates. After the receiving server restarts, an old version alone counts as unknown and closes the check until that computer reports again.

### 2. Under-block

If the list cannot be read or the evidence is missing, the card stays as it was.

### 3. Level-of-abstraction fit

Simplest sound route: A version from another pairing cannot establish support. An actual report always takes priority over the version.

### Framework generality

Use the last capability report. If a restart erased it, check the last directly reported version for the current pairing.

### 4. Signal and authority

A version from another pairing cannot establish support. An actual report always takes priority over the version. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The existing Work Board rules still determine whether this agent may change this card.

### 5. Interactions

The rules about who may change a card and all checks for other records stay the same.

### 6. External surfaces

On the Work Board, the agent can withdraw a card that no longer needs attention and restore it if the work returns.

### 7. Multi-machine posture

Version 1.3.2216 first included this reader. The existing machine registry remembers the last direct version for this pairing.

### 8. Rollback cost

Revert the change to the reader check. The records and stored versions require no migration.

### Conclusion

On the Work Board, the agent can withdraw a card that no longer needs attention and restore it if the work returns. The tests cover an hour asleep, eight days away, the seven-day boundary, a returning old reader, a server restart, a changed pairing and an unreadable registry.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The Work Board reads the registry again on each withdrawal or restoration.

### Evidence pointers

tests/e2e/agent-work-cards-alive.test.ts, tests/unit/work-card-agent-withdraw.test.ts. The tests cover an hour asleep, eight days away, the seven-day boundary, a returning old reader, a server restart, a changed pairing and an unreadable registry.

### Seen before

An agent could not withdraw or restore its own card after another computer had slept for fifteen minutes, even when that computer could read the change.

### Constitution check

The review of the clarified description on 30 December 2026 at 13:31 Pacific checked 113 standards and raised one question about the age of a report.

The example raised in both readings is a computer with a working reader that sleeps for eight days. The proposed check accepts that report. The fifteen-minute refusal is removed. Only a report that lacks support blocks the action through day seven. An older reader can reject a new record and stop copying later changes. The same seven-day limit is already used for computer rows and document decisions. A direct report from a returning computer takes priority. After a restart the server cannot infer support from an old version and waits for a report instead.

### Second-pass review

**Reviewer:** Jobs and Projects

**Verdict:** PASS on code and meaning

The first review identified a problem after a server restart. Capability reports are held in memory. The reviewer checked the second revision and verified that version 1.3.2216 was the first release with the reader. The test uses the machine registry and a temporary evidence store. The reviewer read the changes and left test execution to the build team.

Tier 1. Runtime file: src/core/WorkBoardService.ts, src/server/routes.ts. Test file: tests/e2e/agent-work-cards-alive.test.ts, tests/unit/work-card-agent-withdraw.test.ts.

- **Harm removed.** An agent could not withdraw or restore its own card after another computer had slept for fifteen minutes, even when that computer could read the change.
- **Smallest change.** Use the last capability report. If a restart erased it, check the last directly reported version for the current pairing.
- **Left out on purpose.** The rules about who may change a card and all checks for other records stay the same. A computer without the reader can return after more than seven days and exchange records before it updates. After the receiving server restarts, an old version alone counts as unknown and closes the check until that computer reports again.
- **Over-block and under-block.** A computer without the reader can return after more than seven days and exchange records before it updates. After the receiving server restarts, an old version alone counts as unknown and closes the check until that computer reports again.
- **Failure.** If the list cannot be read or the evidence is missing, the card stays as it was.
- **Does the server wait?** A report without the reader blocks the operation for seven days, including the exact boundary.
- **Layer and authority.** A version from another pairing cannot establish support. An actual report always takes priority over the version. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Version 1.3.2216 first included this reader. The existing machine registry remembers the last direct version for this pairing.
- **External surfaces.** On the Work Board, the agent can withdraw a card that no longer needs attention and restore it if the work returns.
- **Rollback.** Revert the change to the reader check. The records and stored versions require no migration.
- LIVE: after installation on the computer changing the card

### Seen before

An agent could not withdraw or restore its own card after another computer had slept for fifteen minutes, even when that computer could read the change.

### Constitution check

The review of the clarified description on 30 December 2026 at 13:31 Pacific checked 113 standards and raised one question about the age of a report.

The example raised in both readings is a computer with a working reader that sleeps for eight days. The proposed check accepts that report. The fifteen-minute refusal is removed. Only a report that lacks support blocks the action through day seven. An older reader can reject a new record and stop copying later changes. The same seven-day limit is already used for computer rows and document decisions. A direct report from a returning computer takes priority. After a restart the server cannot infer support from an old version and waits for a report instead.

### Framework generality

Use the last capability report. If a restart erased it, check the last directly reported version for the current pairing.

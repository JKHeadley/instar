# Side-Effects Review — Group: A work card shows who owns it and what it is waiting for

**Version / slug:** `group-owner-and-links-of-a-work-card`

**Change class:** capability — ladder: not applicable: one line that names who owns a card and two lists that show which cards wait for each other, they start, approve and send nothing, need no rollout switch, and a revert takes them away

1. **Harm, one per member:** (1) Whoever opened a card could not see whom to turn to, and responsibility could not be handed on in the record. (2) Whoever opened a card could not see what had to be finished first, and whoever opened the other card could not see who was waiting for it.
2. **Smallest change:** (1) One optional owner for a card, kept as an ordinary record of the card: who handed it on, to whom and when. One line on the opened card, one kind of record for the agent and one address for a paired phone of the team. (2) One kind of record that links a card to the card it waits for, and one that removes the link. Two short lists on the opened card, one in each direction, with links that open the other card.
3. **Left out:** (1) No button on the page or in the apps to hand a card on. Notices, reminders and any right that would come with owning a card are not part of it. (2) A link holds no work back, starts none and changes no approval. Notices, reminders, a date and a button for making a link are not part of it.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A work card shows who owns it | group-owner-and-links-of-a-work-card.md | upgrades/side-effects/owner-and-links-of-a-work-card.eli16.md |
| A work card shows what it is waiting for | group-owner-and-links-of-a-work-card.md | upgrades/side-effects/owner-and-links-of-a-work-card.eli16.md |

In `work.js` S2681 adds the line for the owner and S2682 the two lists behind it. In `WorkBoardService.ts` S2681 adds the handover and S2682 the link between two cards. In `WorkCardStore.ts` both keep their records in lists of their own. In `workBoardViews.ts` S2681 adds the owner to a card and S2682 the cards on both sides of a link. In `workBoardRoutes.ts` S2681 adds the record of a handover and S2682 the record of a link. In `work-board-alive.test.ts` S2681 walks the owner through the real routes and S2682 a link. In `work-board-routes.test.ts` S2681 tests who may see the owner and S2682 who may see a link. In `WorkBoardService.test.ts` S2681 tests handovers and S2682 links set at the same time. S2682 was sealed on the head of S2681, and the joined run tests both together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both let an opened card say what a reader asks first, and the second stands on the first in the same store, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** Neither the owner nor a link is read by the part that decides what may run, so together they start, stop and approve nothing either.
- **Which setting removes it?** For the owner of a card no setting is added. For the links between cards no setting is added.

## Side-effects questions

1. **Over-block:** A person without access to the conversation cannot become owner, although the owner of the agent might want that. Access has to be given first, in its own place. Cards that the server keeps itself cannot wait for others, because they are written again from what they copy. This is refused with a reason.
2. **Under-block:** Two computers without a connection can each confirm a handover, and one of them is dropped when they meet again. The person whose change was dropped is not told, but the card shows who owns it now. Two cards can name each other. That is shown on both and holds nothing back. The agent removes the link that is wrong.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The owner of the agent can set every owner. A team member can hand on only a card that they own and can still read. The agent can name a first owner and hand on its own card, never take one away from a person. The owner of the agent and the agent itself can set and remove a link. Team members and sessions tied to one conversation cannot. A reader sees only cards that they may read already. See docs/signal-vs-authority.md.
5. **Interactions:** Neither the owner nor a link is read by the part that decides what may run, so together they start, stop and approve nothing either. The line "Carried by" stays and means who does the work. An owner does not change the content of a card, so an approval stays valid. The reminder for quiet cards is not reset by a handover. It stands on the change about the owner of a card. The line "Waiting on" stays and names the person or agent who has to answer; the new lists name cards.
6. **External surfaces:** One line on the opened card, one kind of record, one address for paired phones and one paragraph in the instructions of the agent. No message, notice or push; Two lists on the opened card, two kinds of record and one paragraph in the instructions of the agent. No message, notice or push.
7. **Multi-machine posture:** The owner travels with the record of the card. All computers read the records in the same order, so after they have exchanged them they name the same owner. An older version reads the record as an edit that changes nothing. A link travels with the record of the waiting card. Two computers without a connection can make opposite links; both stay, and every computer shows both.
8. **Rollback cost:** revert the commit, or one member's files. After a revert owners that were set are no longer shown, and their records are read as edits that change nothing. After a revert links that were set are no longer shown, and their records are read as edits that change nothing.

## Framework generality

The board and its records are the same for every engine. Nothing in the links asks which engine is running.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the seven planned cases of 151 fail. With it all 31389 cases of the 1143 named files pass.
- Without the change exactly the four planned cases of 86 fail. With it all 20717 cases of the 190 named files pass.

## 6b. Operator-surface quality

One line more on an opened card that has an owner. Two short lists on an opened card that has links; an empty list is not shown.

## 6c. Delight the user

Whoever opens a card sees whom to ask and what has to be finished first.

The pictures come from a real browser with invented content.

A card with an owner, opened, 390 and 1280 points wide, first owned by a person and then by the agent:

- Before: upgrades/side-effects/shots/who-owns-a-card/before-person-390.png
- After: upgrades/side-effects/shots/who-owns-a-card/after-person-390.png

- Before: upgrades/side-effects/shots/who-owns-a-card/before-person-1280.png
- After: upgrades/side-effects/shots/who-owns-a-card/after-person-1280.png

- Before: upgrades/side-effects/shots/who-owns-a-card/before-agent-390.png
- After: upgrades/side-effects/shots/who-owns-a-card/after-agent-390.png

- Before: upgrades/side-effects/shots/who-owns-a-card/before-agent-1280.png
- After: upgrades/side-effects/shots/who-owns-a-card/after-agent-1280.png

A card that waits for two others, and a card that another one waits for, 390 and 1280 points wide:

- Before: upgrades/side-effects/shots/what-a-card-waits-for/before-waiting-390.png
- After: upgrades/side-effects/shots/what-a-card-waits-for/after-waiting-390.png

- Before: upgrades/side-effects/shots/what-a-card-waits-for/before-waiting-1280.png
- After: upgrades/side-effects/shots/what-a-card-waits-for/after-waiting-1280.png

- Before: upgrades/side-effects/shots/what-a-card-waits-for/before-needed-390.png
- After: upgrades/side-effects/shots/what-a-card-waits-for/after-needed-390.png

- Before: upgrades/side-effects/shots/what-a-card-waits-for/before-needed-1280.png
- After: upgrades/side-effects/shots/what-a-card-waits-for/after-needed-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. A handover is always started by a person or by the agent in answer to a request. It repeats nothing by itself. A link is set by a person or by the agent in answer to a request. Nothing walks along the links, so two cards that name each other cause no loop.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - A work card shows who owns it: 2026-12-25 #5160 "A link that names two work cards says so"; 2026-12-27 #5517 "The Work board shows how handed-over work was delivered against its first date"; 2026-12-24 #5114 "The owner can answer "Not yet" on a project card".
  - A work card shows what it is waiting for: 2026-12-27 #5462 "A card that waits for approval also shows its open question"; 2026-12-25 #5160 "A link that names two work cards says so"; 2026-12-26 #5332 "A project card names a way to answer that is really there".
- **Differs:** The card named who carries out the work, never who answers for it. Waiting on named a person or an agent, never another card.

## Constitution check

Checked for each change by 1 January 2027 (one check for the owner of a card; one check for the links between cards), every run completed; every point is answered in the member's record: One completed check for the owner of a card with five points, one changed the code, all answered in the record, One completed check for the links between cards with six points, two changed the code, all answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (Grouping and Publishing, who did not build the change), each one opened:** upgrades/side-effects/shots/who-owns-a-card/before-person-390.png, upgrades/side-effects/shots/who-owns-a-card/after-person-390.png, upgrades/side-effects/shots/who-owns-a-card/before-person-1280.png, upgrades/side-effects/shots/who-owns-a-card/after-person-1280.png, upgrades/side-effects/shots/who-owns-a-card/before-agent-390.png, upgrades/side-effects/shots/who-owns-a-card/after-agent-390.png, upgrades/side-effects/shots/who-owns-a-card/before-agent-1280.png, upgrades/side-effects/shots/who-owns-a-card/after-agent-1280.png, upgrades/side-effects/shots/what-a-card-waits-for/before-waiting-390.png, upgrades/side-effects/shots/what-a-card-waits-for/after-waiting-390.png, upgrades/side-effects/shots/what-a-card-waits-for/before-waiting-1280.png, upgrades/side-effects/shots/what-a-card-waits-for/after-waiting-1280.png, upgrades/side-effects/shots/what-a-card-waits-for/before-needed-390.png, upgrades/side-effects/shots/what-a-card-waits-for/after-needed-390.png, upgrades/side-effects/shots/what-a-card-waits-for/before-needed-1280.png, upgrades/side-effects/shots/what-a-card-waits-for/after-needed-1280.png. Before, the top part of the card ends with the line Why you. After, one quiet line follows it: Card owner with a name or The agent. Approve stays the strongest button and stands on the first screen at both widths, and nothing is cut off. The data is made up. Before, nothing on the card speaks of other cards. After, a short list at the end of the top part names them as links that are high enough for a finger. Approve stays on the first screen at both widths, and nothing is cut off. The data is made up.

## Member: A work card shows who owns it

- **Harm:** A card on the work board says who carries out the work, but it had no place for the person or agent who answers for it. On 31 December 2026 the board of the version then installed had no field, no address and no line for it. Whoever opened a card could not see whom to turn to, and responsibility could not be handed on in the record.
- **Smallest change:** One optional owner for a card, kept as an ordinary record of the card: who handed it on, to whom and when. One line on the opened card, one kind of record for the agent and one address for a paired phone of the team.
- **Left out on purpose:** No button on the page or in the apps to hand a card on. Waiting for other cards, notices, reminders and any right that would come with owning a card are not part of it.

### Summary of the change

WorkBoardService.passOwner checks who hands on the card, the state that caller saw and whether the new owner may read it, and then writes one record of the kind edited with an owner change. indexBoard reads these records into a list of their own, in the order of the journal, and keeps them away from the calculation of what may run. cardJson adds the owner for readers who may see it. passCardFromDevice does the same for a paired phone, with the access checks of the phone addresses.

### Decision-point inventory

Whether the caller may hand on this card: the owner of the agent always, a member only as the present owner with access to the conversation. Whether the named person may read the card. Whether the state the caller saw is still the newest one.

### 1. Over-block

A person without access to the conversation cannot become owner, although the owner might want that. Access has to be given first, in its own place. Cards that the server keeps itself cannot have an owner.

### 2. Under-block

Two computers without a connection can each confirm a handover, and one of them is dropped when they meet again. The person whose change was dropped is not told, but the card shows who owns it now, and both entries stay in its record.

### 3. Level-of-abstraction fit

Simplest sound route: The store of the card keeps the record, and the board reads it into a list of its own. The part that decides what runs never sees it.

### Framework generality

The board and its records are the same for every agent framework. Nothing here asks which one is running.

### 4. Signal and authority

The owner of the agent can set and change every owner. A team member can hand on only a card that they own and can still read. The agent can name the first owner of a card and hand on a card that it owns itself. It cannot take a card away from a person. A card whose owner was taken out counts as a card without an owner. Owning a card gives no right to approve, spend, send or read. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. Who may hand on a card follows from the record and the existing access rules. No model call is added.

### 5. Interactions

The existing line “Carried by” stays and means something else: who does the work. Approvals are bound to the content of a card, and an owner does not change that content, so an approval stays valid. The reminder for quiet cards is not reset by a handover.

### 6. External surfaces

One line on the opened card, one kind of record, one address for paired phones and one paragraph in the instructions of the agent. No message, notice or push.

### 6b. Operator-surface quality

One line is added to an opened card that has an owner. Nothing has to be decided or looked up, and no key is shown. A card without an owner looks exactly as before: its picture is the same file, byte for byte, in the old and the new page.

**First contact:** Work, Work board, a tap on a card. **Words:** “Card owner · Mara” or “Card owner · The agent”.

### 6c. Delight the user

I opened all eight pictures, at 390 by 844 and at 1280 by 728. All cards and names in them are invented.

1. Clear visual hierarchy: the title, the question and “Why you” come first. The owner is the last and quiet line of the top part.
2. One obvious next action: “Approve” stays the strongest button and stands on the first screen at both widths.
3. Calm spacing and type: the line uses the style that “Why you” uses already.
4. No internal ids or raw formatting: a name or “The agent”.
5. Nothing runs past the edge, also on the phone.

A card that a person owns. Phone

- Before: upgrades/side-effects/shots/who-owns-a-card/before-person-390.png

![Before: A card that a person owns. Phone](shots/who-owns-a-card/before-person-390.png)

- After: upgrades/side-effects/shots/who-owns-a-card/after-person-390.png

![After: A card that a person owns. Phone](shots/who-owns-a-card/after-person-390.png)

A card that the agent owns. Phone

- Before: upgrades/side-effects/shots/who-owns-a-card/before-agent-390.png

![Before: A card that the agent owns. Phone](shots/who-owns-a-card/before-agent-390.png)

- After: upgrades/side-effects/shots/who-owns-a-card/after-agent-390.png

![After: A card that the agent owns. Phone](shots/who-owns-a-card/after-agent-390.png)

A card that a person owns. Computer

- Before: upgrades/side-effects/shots/who-owns-a-card/before-person-1280.png

![Before: A card that a person owns. Computer](shots/who-owns-a-card/before-person-1280.png)

- After: upgrades/side-effects/shots/who-owns-a-card/after-person-1280.png

![After: A card that a person owns. Computer](shots/who-owns-a-card/after-person-1280.png)

A card that the agent owns. Computer

- Before: upgrades/side-effects/shots/who-owns-a-card/before-agent-1280.png

![Before: A card that the agent owns. Computer](shots/who-owns-a-card/before-agent-1280.png)

- After: upgrades/side-effects/shots/who-owns-a-card/after-agent-1280.png

![After: A card that the agent owns. Computer](shots/who-owns-a-card/after-agent-1280.png)

### 7. Multi-machine posture

The owner is a record in the journal of the card and travels with it to the other computers of the agent. All computers read the records in the same order, so after they have exchanged them they name the same owner. Two computers without a connection can both accept a change; once they are connected again one of the two counts. This is not a lock across computers. A computer with the older version reads the record as an edit that changes nothing, which was tried with the older program. It leaves the owner out, and it may count the edit as fresh activity on the card.

### 8. Rollback cost

Revert the commit. Cards keep working. Owners that were set are no longer shown, and their records are read as edits that change nothing.

### Conclusion

A card can say who answers for it, and nothing that runs, costs or is approved depends on that line. On the code before the change the seven planned cases fail on their assertions, and all of them pass with it.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A handover is always started by a person or by the agent in answer to a request. It repeats nothing by itself.

### Evidence pointers

tests/unit/WorkBoardService.test.ts, tests/unit/mobile-app-people-roles.test.ts, tests/integration/work-board-routes.test.ts, tests/integration/team-access-status-table.test.ts, tests/e2e/work-board-alive.test.ts. On the code before the change the seven planned cases fail on their assertions, and all of them pass with it.

### Seen before

- **On an opened card with an owner:** the line “Card owner · Mara” or “Card owner · The agent”, last in the top part.
- **On a card without an owner:** nothing new.
- **Limit:** the page and the apps have no button for setting an owner or handing a card on. The agent names the first owner when it is told to. A card that a person owns can be handed on only from that person’s paired phone, or by the owner of the agent with phone or PIN, and no screen offers that yet.
- **Limit:** a team member who reads a card that the agent keeps for itself does not see its owner.
- **Limit:** a computer with an older version keeps working with the card, but it does not show the owner and may not pass the entry on.
- **What the owner of the agent has to do:** nothing.
- **Searched before building:** the card store, the board, its two detail addresses, the list of phone addresses and earlier attempts.
- **Found:** #3599 of November had a first form of owners together with other parts and was closed with conflicts.
- **Difference:** only the owner is taken from it. The record is kept apart from the calculation that decides what may run, so nothing that starts work can change through it.

### Constitution check

One completed run on 1 January 2027 at 00:07 Pacific, 113 standards, five possible points. One of them changed the code:

- **A fixed limit without a reason (Boundaries Come From Governance, Not Self-Declaration):** right, and changed. In the version that was checked, the agent could not name an owner on a card that a person had asked for, even when it was told to. No harm was known that this would prevent, because owning a card gives no right. Now the agent may name the first owner of any card it can write to. One limit stays: it cannot take a card away from a person who owns it. Cards that the server keeps itself are written again by the server and have no owner; this is a matter of who writes the card, not of trust.
- **A confirmed handover that is dropped (Nothing That Mattered Is Silently Lost):** this can happen only when two computers without a connection hand on the same card. Both entries stay in the record of the card, and the card shows the owner that counts. A notice to the person is left out on purpose, because this change sends no messages. It is named as a limit.
- **No way on the phone (Mobile-Complete Operator Actions):** the first owner can now be named from a phone by telling the agent. Handing on a card that a person owns has an address for paired phones but no button yet. The papers say so, and nobody is told that it works from a screen.
- **No path of stages for a new ability (Maturation Path):** the change shows one fact and keeps one record. It starts, approves and sends nothing, and it takes no decision, so there is no behavior to try out quietly first.
- **Only one owner (Judgment Within Floors):** the line answers one question: whom to turn to. With several names that answer would be open again. Others who help can stand in the text of the card, as before, and the owner can be changed at any time.

### Second-pass review

**Reviewer:** Identity and Security for the code, Dashboard Makeover for the page, not the author.

**Verdict:** PASS for the code on January 1, 2027, on head a672df70720b8c3b0b238c40fea5db76087ec53c, and YES for the page on the same day.

1. In a first form a card that the agent keeps for itself could show its owner to a team member. Now the owner and the details of the change are left out for such a reader on both addresses.
2. In a second form such a shared card could no longer be opened at all. The earlier access check is back, and only the new fields are left out.
3. The handover from a phone is checked where the phone itself is checked, and that place gives out no proof that could be used for anything else.
4. Two computers can each accept a handover before they have exchanged their records. The papers say so.
5. After the constitution check one condition changed: the agent may name the first owner of any card that has none, also of a card a person made and of a card whose owner was taken out on purpose. The reviewer read this change and passed it. A person who owns a card keeps it. The page did not change. Later one import line moved to another place in its file, and the reviewer read that too.
6. The code was first read on an earlier base. It was then joined with the newer one, and every changed line is equal. The test runs were made again on the new head and are listed apart.
7. All eight pictures were **opened by the reviewer**, Dashboard Makeover, on January 1, 2027: `upgrades/side-effects/shots/who-owns-a-card/before-person-390.png`, `upgrades/side-effects/shots/who-owns-a-card/after-person-390.png`, `upgrades/side-effects/shots/who-owns-a-card/before-person-1280.png`, `upgrades/side-effects/shots/who-owns-a-card/after-person-1280.png`, `upgrades/side-effects/shots/who-owns-a-card/before-agent-390.png`, `upgrades/side-effects/shots/who-owns-a-card/after-agent-390.png`, `upgrades/side-effects/shots/who-owns-a-card/before-agent-1280.png`, `upgrades/side-effects/shots/who-owns-a-card/after-agent-1280.png`. Both owner lines can be read under “Why you” and leave the decision buttons in view.

Tier 1. Runtime file: dashboard/console/work.js, src/core/WorkBoardService.ts, src/core/WorkCardStore.ts, src/core/workBoardViews.ts, src/data/awareness/card-owner.md, src/server/everydayPhoneTap.ts, src/server/mobilePairingRoutes.ts, src/server/routes.ts, src/server/workBoardRoutes.ts. Test file: tests/unit/WorkBoardService.test.ts, tests/unit/mobile-app-people-roles.test.ts, tests/integration/work-board-routes.test.ts, tests/integration/team-access-status-table.test.ts, tests/e2e/work-board-alive.test.ts.

- **Harm removed.** A card on the work board says who carries out the work, but it had no place for the person or agent who answers for it. On 31 December 2026 the board of the version then installed had no field, no address and no line for it. Whoever opened a card could not see whom to turn to, and responsibility could not be handed on in the record.
- **Smallest change.** One optional owner for a card, kept as an ordinary record of the card: who handed it on, to whom and when. One line on the opened card, one kind of record for the agent and one address for a paired phone of the team.
- **Left out on purpose.** No button on the page or in the apps to hand a card on. Waiting for other cards, notices, reminders and any right that would come with owning a card are not part of it.
- **Over-block and under-block.** Over-block: an owner cannot hand a card to somebody who may not read it. Under-block: none known for reading; see the limits for older versions.
- **Failure.** If the card cannot be written, the old owner stays and the address answers with the reason. If the state has changed in the meantime, the answer is a conflict and the card is read again.
- **Does the server wait?** No. One record is written on this computer, as for any edit of a card.
- **Layer and authority.** The owner of the agent can set and change every owner. A team member can hand on only a card that they own and can still read. The agent can name the first owner of a card and hand on a card that it owns itself. It cannot take a card away from a person. A card whose owner was taken out counts as a card without an owner. Owning a card gives no right to approve, spend, send or read. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The owner is a record in the journal of the card and travels with it to the other computers of the agent. All computers read the records in the same order, so after they have exchanged them they name the same owner. Two computers without a connection can both accept a change; once they are connected again one of the two counts. This is not a lock across computers. A computer with the older version reads the record as an edit that changes nothing, which was tried with the older program. It leaves the owner out, and it may count the edit as fresh activity on the card.
- **External surfaces.** One line on the opened card, one kind of record, one address for paired phones and one paragraph in the instructions of the agent. No message, notice or push.
- **Rollback.** Revert the commit. Cards keep working. Owners that were set are no longer shown, and their records are read as edits that change nothing.
- LIVE: On one invented card the agent sets an owner, the card shows the line, and the approval state is the same as before.

### Seen before

- **On an opened card with an owner:** the line “Card owner · Mara” or “Card owner · The agent”, last in the top part.
- **On a card without an owner:** nothing new.
- **Limit:** the page and the apps have no button for setting an owner or handing a card on. The agent names the first owner when it is told to. A card that a person owns can be handed on only from that person’s paired phone, or by the owner of the agent with phone or PIN, and no screen offers that yet.
- **Limit:** a team member who reads a card that the agent keeps for itself does not see its owner.
- **Limit:** a computer with an older version keeps working with the card, but it does not show the owner and may not pass the entry on.
- **What the owner of the agent has to do:** nothing.
- **Searched before building:** the card store, the board, its two detail addresses, the list of phone addresses and earlier attempts.
- **Found:** #3599 of November had a first form of owners together with other parts and was closed with conflicts.
- **Difference:** only the owner is taken from it. The record is kept apart from the calculation that decides what may run, so nothing that starts work can change through it.

### Constitution check

One completed run on 1 January 2027 at 00:07 Pacific, 113 standards, five possible points. One of them changed the code:

- **A fixed limit without a reason (Boundaries Come From Governance, Not Self-Declaration):** right, and changed. In the version that was checked, the agent could not name an owner on a card that a person had asked for, even when it was told to. No harm was known that this would prevent, because owning a card gives no right. Now the agent may name the first owner of any card it can write to. One limit stays: it cannot take a card away from a person who owns it. Cards that the server keeps itself are written again by the server and have no owner; this is a matter of who writes the card, not of trust.
- **A confirmed handover that is dropped (Nothing That Mattered Is Silently Lost):** this can happen only when two computers without a connection hand on the same card. Both entries stay in the record of the card, and the card shows the owner that counts. A notice to the person is left out on purpose, because this change sends no messages. It is named as a limit.
- **No way on the phone (Mobile-Complete Operator Actions):** the first owner can now be named from a phone by telling the agent. Handing on a card that a person owns has an address for paired phones but no button yet. The papers say so, and nobody is told that it works from a screen.
- **No path of stages for a new ability (Maturation Path):** the change shows one fact and keeps one record. It starts, approves and sends nothing, and it takes no decision, so there is no behavior to try out quietly first.
- **Only one owner (Judgment Within Floors):** the line answers one question: whom to turn to. With several names that answer would be open again. Others who help can stand in the text of the card, as before, and the owner can be changed at any time.

### Framework generality

The board and its records are the same for every agent framework. Nothing here asks which one is running.

## Member: A work card shows what it is waiting for

- **Harm:** A card on the work board could not say that it waits for another card. On 31 December 2026 the board of the version then installed had no field and no line for it. Whoever opened a card could not see what had to be finished first, and whoever opened the other card could not see who was waiting for it.
- **Smallest change:** One kind of record that links a card to the card it waits for, and one that removes the link. Two short lists on the opened card, one in each direction, with links that open the other card.
- **Left out on purpose:** A link holds no work back, starts none and changes no approval. Notices, reminders, a date and a button for making a link are not part of it.

### Summary of the change

CardDependencies holds the links in both directions. WorkBoardService.setBlock checks the two cards and writes one record of the kind edited with a link. cardLinks gives the open cards on both sides that the reader may see. cardJson adds them to the card, and the page shows them as two lists.

### Decision-point inventory

Whether a card is to wait for itself. Whether the reader may see the card at the other end. Whether that card is still open.

### 1. Over-block

Cards that the server keeps itself cannot wait for others, because they are written again from what they copy. This is refused with a reason.

### 2. Under-block

Two cards can name each other. That is shown on both and holds nothing back. The agent removes the link that is wrong.

### 3. Level-of-abstraction fit

Simplest sound route: The store of the card keeps the record, and the board reads the links into a list of its own. The part that decides what runs never sees it.

### Framework generality

The board and its records are the same for every agent framework. Nothing here asks which one is running.

### 4. Signal and authority

The owner of the agent and the agent itself can set and remove a link. Team members and sessions tied to one conversation cannot. A reader sees only cards that they may read already. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

“Waiting on” in the details of a card stays and names the person or agent who has to answer. The new lists name cards. An approval is bound to the content of a card and stays valid. The reminder for quiet cards is not reset by a link.

### 6. External surfaces

Two lists on the opened card, two kinds of record and one paragraph in the instructions of the agent. No message, notice or push.

### 6b. Operator-surface quality

An opened card gets a short list when it waits for other cards, and another when other cards wait for it. A tap on a line opens that card. An empty list is not shown at all. Nothing has to be looked up, and no key is shown.

**First contact:** Work, Work board, a tap on a card. **Words:** “This card is waiting for” and “These cards are waiting for this one”.

### 6c. Delight the user

I opened all eight pictures, at 390 by 844 and at 1280 by 728. All cards and names in them are invented.

1. Clear visual hierarchy: the question of the card comes first, the lists are the last part of the top.
2. One obvious next action: “Approve” stays the strongest button and stands on the first screen at both widths, also with two links.
3. Comfortable to tap: every link is 44 pixels high and the lines do not overlap. In a first form they were 16 pixels high, which the reader of the page refused.
4. Calm spacing and type: the style of the link to the full conversation is used again.
5. No internal ids or raw formatting: the title of the other card is the link. A long title wraps and nothing runs past the edge.

A card that waits for two others. Phone

- Before: upgrades/side-effects/shots/what-a-card-waits-for/before-waiting-390.png

![Before: A card that waits for two others. Phone](shots/what-a-card-waits-for/before-waiting-390.png)

- After: upgrades/side-effects/shots/what-a-card-waits-for/after-waiting-390.png

![After: A card that waits for two others. Phone](shots/what-a-card-waits-for/after-waiting-390.png)

A card that another one waits for. Phone

- Before: upgrades/side-effects/shots/what-a-card-waits-for/before-needed-390.png

![Before: A card that another one waits for. Phone](shots/what-a-card-waits-for/before-needed-390.png)

- After: upgrades/side-effects/shots/what-a-card-waits-for/after-needed-390.png

![After: A card that another one waits for. Phone](shots/what-a-card-waits-for/after-needed-390.png)

A card that waits for two others. Computer

- Before: upgrades/side-effects/shots/what-a-card-waits-for/before-waiting-1280.png

![Before: A card that waits for two others. Computer](shots/what-a-card-waits-for/before-waiting-1280.png)

- After: upgrades/side-effects/shots/what-a-card-waits-for/after-waiting-1280.png

![After: A card that waits for two others. Computer](shots/what-a-card-waits-for/after-waiting-1280.png)

A card that another one waits for. Computer

- Before: upgrades/side-effects/shots/what-a-card-waits-for/before-needed-1280.png

![Before: A card that another one waits for. Computer](shots/what-a-card-waits-for/before-needed-1280.png)

- After: upgrades/side-effects/shots/what-a-card-waits-for/after-needed-1280.png

![After: A card that another one waits for. Computer](shots/what-a-card-waits-for/after-needed-1280.png)

### 7. Multi-machine posture

A link is a record in the journal of the waiting card and travels with it to the other computers of the agent. All computers read the records in the same order. If two computers without a connection make links in opposite directions, both stay and every computer shows both. A computer with the older version reads the record as an edit that changes nothing, which was tried with the older program. It leaves the link out, and it may count the edit as fresh activity on the card.

### 8. Rollback cost

Revert the commit. Cards keep working. Links that were set are no longer shown, and their records are read as edits that change nothing.

### Conclusion

Two cards can show that one waits for the other, and nothing that runs, costs or is approved depends on it. On the code before the change the four planned cases fail on their assertions, and all of them pass with it.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. A link is always set by a person or by the agent in answer to a request. It repeats nothing by itself, and nothing walks along the links, so two cards that name each other cause no loop.

### Evidence pointers

tests/unit/WorkBoardService.test.ts, tests/integration/work-board-routes.test.ts, tests/e2e/work-board-alive.test.ts. On the code before the change the four planned cases fail on their assertions, and all of them pass with it.

### Seen before

- **On a card that waits:** “This card is waiting for” with a link to each card.
- **On the other card:** “These cards are waiting for this one” with a link back.
- **When the other card is finished:** the link disappears on both sides. It comes back if the card is opened again.
- **Limit:** a link stops no work. An agent can still work on a card that waits.
- **Limit:** the page and the apps have no button for a link. A person tells the agent.
- **Limit:** a session that is tied to one conversation cannot set a link, because a link joins two cards.
- **Limit:** a reader who may see only one of the two cards gets no sign of the other.
- **Limit:** a computer with an older version keeps working with the card, but it does not show the link and may not pass the entry on.
- **What the owner has to do:** nothing.
- **Searched before building:** the card store, the board, its two detail addresses, the record of joined cards and earlier attempts.
- **Found:** #3599 of November had a first form of such links together with other parts and was closed with conflicts.
- **Difference:** only the links are taken from it, and they are kept apart from the calculation that decides what may run.

### Constitution check

One completed run on 1 January 2027 at 00:10 Pacific, 113 standards, six possible points:

- **A confirmed link that is left out (Nothing That Mattered Is Silently Lost):** right for the version that was checked, and changed. Two computers that set opposite links at the same time now both keep them, and both cards show them.
- **No circles (Judgment Within Floors):** right, and changed. The fixed limit is gone. The links only inform and nothing walks along them, so two cards that name each other hold nothing up. Only a card that waits for itself is refused, because that is a wrong entry.
- **Cards that the server keeps itself (Boundaries Come From Governance, Not Self-Declaration):** such a card is a copy of something the server watches, and it is written again from there. An older version reads a link as an edit with an empty source, which would cut such a card off from what it copies. So this is a matter of who writes the card, not of trust. Such a card can still be the one that others wait for.
- **Team members (An Instar Agent Always Serves a Team):** no team member can edit a work card today, with or without this change, and no permission for it exists that could be read here. A link follows the same rule as every other edit of a card. Team members see the links of cards they may read.
- **Sessions tied to one conversation (Boundaries Come From Governance, Not Self-Declaration):** every card has a conversation of its own, so such a session never reaches two cards. A link would always name a card outside of its conversation. The agent itself can set it.
- **No path of stages for a new ability (Maturation Path):** the change shows a fact and keeps a record. It starts, stops, approves and sends nothing and takes no decision, so there is no behavior to try out quietly first.

### Second-pass review

**Reviewer:** Identity and Security for the code, Dashboard Makeover for the page, not the author.

**Verdict:** PASS for the code on January 1, 2027, on head 7ced931a2db548e0b03eeb20bfdd0edacc9c355c, and YES for the page on the same day.

1. In a first form a reader could have learned from a link that a hidden card exists. Now a card that the reader may not see gives no title, no number and no empty list, in both directions.
2. A card that the agent keeps for itself shows its links to the owner and the agent only. The same rule covers both addresses of a single card.
3. A link only describes waiting. It starts and stops no work and changes no approval.
4. The links on the page were 16 pixels high at first, and the reader of the page said no. They are 44 pixels high now.
5. After the constitution check one limit was taken out: two cards may name each other now, and both links stay, also when two computers set them at the same time. Only a card that waits for itself is refused. The reviewer read this change on the final code and passed it. It was then put on the sealed change for the owner of a card, with equal lines.
6. The code was first read on an earlier base. After the last change all test runs were made again on the final code, and they are listed apart.
7. All eight pictures were **opened by the reviewer**, Dashboard Makeover, on January 1, 2027: `upgrades/side-effects/shots/what-a-card-waits-for/before-waiting-390.png`, `upgrades/side-effects/shots/what-a-card-waits-for/after-waiting-390.png`, `upgrades/side-effects/shots/what-a-card-waits-for/before-waiting-1280.png`, `upgrades/side-effects/shots/what-a-card-waits-for/after-waiting-1280.png`, `upgrades/side-effects/shots/what-a-card-waits-for/before-needed-390.png`, `upgrades/side-effects/shots/what-a-card-waits-for/after-needed-390.png`, `upgrades/side-effects/shots/what-a-card-waits-for/before-needed-1280.png`, `upgrades/side-effects/shots/what-a-card-waits-for/after-needed-1280.png`. The links are clearly separated at both widths, and with two links all four buttons for the decision stay in view on the phone.

Tier 1. Runtime file: dashboard/console/work.js, src/core/WorkBoardService.ts, src/core/WorkCardStore.ts, src/core/workBoardViews.ts, src/data/awareness/card-dependencies.md, src/server/workBoardRoutes.ts. Test file: tests/unit/WorkBoardService.test.ts, tests/integration/work-board-routes.test.ts, tests/e2e/work-board-alive.test.ts.

- **Harm removed.** A card on the work board could not say that it waits for another card. On 31 December 2026 the board of the version then installed had no field and no line for it. Whoever opened a card could not see what had to be finished first, and whoever opened the other card could not see who was waiting for it.
- **Smallest change.** One kind of record that links a card to the card it waits for, and one that removes the link. Two short lists on the opened card, one in each direction, with links that open the other card.
- **Left out on purpose.** A link holds no work back, starts none and changes no approval. Notices, reminders, a date and a button for making a link are not part of it.
- **Over-block and under-block.** Over-block: a card cannot wait for itself, which would be a wrong entry. Deliberate departure: docs/specs/agent-work-cards-default.md still says that a link closing a circle is refused. This change allows it, because links only inform, and the sentence is corrected in a following change to the documents. Under-block: none known for reading; see the limits for older versions.
- **Failure.** If the record cannot be written, no link exists and the address answers with the reason. A card that no longer exists or was removed is left out of the lists.
- **Does the server wait?** No. One record is written on this computer. The links are read from memory and worked out again only after one of them has changed.
- **Layer and authority.** The owner of the agent and the agent itself can set and remove a link. Team members and sessions tied to one conversation cannot. A reader sees only cards that they may read already. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A link is a record in the journal of the waiting card and travels with it to the other computers of the agent. All computers read the records in the same order. If two computers without a connection make links in opposite directions, both stay and every computer shows both. A computer with the older version reads the record as an edit that changes nothing, which was tried with the older program. It leaves the link out, and it may count the edit as fresh activity on the card.
- **External surfaces.** Two lists on the opened card, two kinds of record and one paragraph in the instructions of the agent. No message, notice or push.
- **Rollback.** Revert the commit. Cards keep working. Links that were set are no longer shown, and their records are read as edits that change nothing.
- LIVE: On two invented cards the agent sets a link, both cards show it, and it disappears when one of them is finished.

### Seen before

- **On a card that waits:** “This card is waiting for” with a link to each card.
- **On the other card:** “These cards are waiting for this one” with a link back.
- **When the other card is finished:** the link disappears on both sides. It comes back if the card is opened again.
- **Limit:** a link stops no work. An agent can still work on a card that waits.
- **Limit:** the page and the apps have no button for a link. A person tells the agent.
- **Limit:** a session that is tied to one conversation cannot set a link, because a link joins two cards.
- **Limit:** a reader who may see only one of the two cards gets no sign of the other.
- **Limit:** a computer with an older version keeps working with the card, but it does not show the link and may not pass the entry on.
- **What the owner has to do:** nothing.
- **Searched before building:** the card store, the board, its two detail addresses, the record of joined cards and earlier attempts.
- **Found:** #3599 of November had a first form of such links together with other parts and was closed with conflicts.
- **Difference:** only the links are taken from it, and they are kept apart from the calculation that decides what may run.

### Constitution check

One completed run on 1 January 2027 at 00:10 Pacific, 113 standards, six possible points:

- **A confirmed link that is left out (Nothing That Mattered Is Silently Lost):** right for the version that was checked, and changed. Two computers that set opposite links at the same time now both keep them, and both cards show them.
- **No circles (Judgment Within Floors):** right, and changed. The fixed limit is gone. The links only inform and nothing walks along them, so two cards that name each other hold nothing up. Only a card that waits for itself is refused, because that is a wrong entry.
- **Cards that the server keeps itself (Boundaries Come From Governance, Not Self-Declaration):** such a card is a copy of something the server watches, and it is written again from there. An older version reads a link as an edit with an empty source, which would cut such a card off from what it copies. So this is a matter of who writes the card, not of trust. Such a card can still be the one that others wait for.
- **Team members (An Instar Agent Always Serves a Team):** no team member can edit a work card today, with or without this change, and no permission for it exists that could be read here. A link follows the same rule as every other edit of a card. Team members see the links of cards they may read.
- **Sessions tied to one conversation (Boundaries Come From Governance, Not Self-Declaration):** every card has a conversation of its own, so such a session never reaches two cards. A link would always name a card outside of its conversation. The agent itself can set it.
- **No path of stages for a new ability (Maturation Path):** the change shows a fact and keeps a record. It starts, stops, approves and sends nothing and takes no decision, so there is no behavior to try out quietly first.

### Framework generality

The board and its records are the same for every agent framework. Nothing here asks which one is running.

# Side-Effects Review — Group: a card can be approved with the wish not to be asked again, one bad line no longer stops the memory, and the orders of other machines are read signed

**Version / slug:** `group-wish-not-to-be-asked-bad-line-and-signed-orders`

**Change class:** capability — ladder: not applicable: the new choice acts only when the owner taps it, gives no right, and can be taken back on the same card

1. **Harm, one per member:** (1) An owner who approves an everyday step has no way to say that questions of this kind are not needed. The next agent opens the same kind of card again, because it only sees which cards were called not important. (2) When the server starts, it reads the logs of all messages into its conversation memory. One line with a true or false where text belongs ended the whole reading, and the server ran on without summaries and without search. One agent reported this 58 times in June 2026, and the same gap is in the code of today. (3) When several machines work together, the leading one asks the others for their orders and for what they already reminded of. These two questions still carried the access key of the machine that asks, and a machine with a key of its own refused them. Its late orders were not found.
2. **Smallest change:** (1) The agent names the kind of question in one line on the card. The owner can approve with that line, change it first, and take it back. Agents read it in the list they already read before they open a card. (2) One condition in the function that decides about each line: a value that is neither text nor a number nor missing makes the line skipped and counted, like a line without text. (3) The two questions join the list of questions that machines sign and answer for each other, each with its exact address, the orders one page at a time.
3. **Left out:** (1) Any permission, any rule that releases work, the approval itself, cards that spend, go outside the team, open access or belong to another person, and the iPhone app. (2) The second repair of the database program at the start, how a line gets into the log, and the way a new message goes straight into the memory. (3) The secrets page of the app, the spend and token summaries, the list of initiatives, and every change of an order.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A second button on a card for everyday work, with the kind of question above it; agents read the wish before they ask, and it gives no permission | group-wish-not-to-be-asked-bad-line-and-signed-orders.md | upgrades/side-effects/wish-not-to-be-asked-bad-line-and-signed-orders.eli16.md |
| A line of the message log with a value that is neither text nor a number is skipped and counted, and all other lines are read | group-wish-not-to-be-asked-bad-line-and-signed-orders.md | upgrades/side-effects/wish-not-to-be-asked-bad-line-and-signed-orders.eli16.md |
| A machine asks another one for its orders and reminders with a signature and no longer with its own access key | group-wish-not-to-be-asked-bad-line-and-signed-orders.md | upgrades/side-effects/wish-not-to-be-asked-bad-line-and-signed-orders.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each removes one thing: a question that can come back, a memory that stayed off, and orders that were not found. They are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A card without a named kind of act, or whose phrase is already in force on another card, does not offer the wish; the ordinary Approve stays. A message whose text is fine but whose sender name is of the wrong kind is left out of the memory whole; it stays in the log file. A question for the whole order list at once, or for the orders of every machine, is refused before anything is sent; no part of the program asks that way.
2. **Under-block:** An agent that does not read the list may ask again. No code stops it, because a refusal could hold back a decision that is needed. A value that is text but makes no sense, such as a time that is no time, is stored as before. If orders became more than twice as long on average as today, a page could pass what a signed answer may hold; the machine is then named as not read.
3. **Level of abstraction:** each change stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. The wish is a signal that agents read before they ask; it approves and permits nothing. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. Withdrawing an approval ends the wish too. An approval from the phone or from Telegram leaves a wish standing, because those buttons cannot express it. Every tap from an opened card now shows its answer at the foot of the page. The rebuild counts and restores with the same rule, so it still deletes nothing it cannot restore. The machine that answers needs this version too; until then its orders are missing, as they are today.
6. **External surfaces:** two fields on the approve tap, one field on a card, one list beside the lessons, and on the Work page a phrase, a second button, one line on the card and one entry in its history; the technical log counts the skipped lines; two more questions between the paired machines of one agent are signed.
7. **Multi-machine posture:** as in the members' records: the wish stands in the approval record that every machine of the agent already receives, and an older version drops it and keeps the approval; each machine reads its own message logs; the two signed questions need this version on the machine that answers, and until then it is named as not read.
8. **Rollback cost:** revert the commit, or one member's files. No migration; a wish already recorded stays in the approval and is then ignored.

## Framework generality

The cards, the Work page, the conversation memory and the questions between machines are the same for claude-code, codex-cli and gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The wish on a card: without the change 25 of 74 cases of the four test files pass and exactly 49 fail, as planned. With it, joined with main of 26 December, 2294 unit, 282 integration and 59 end-to-end cases pass, none skipped.
- The memory: without the change ten of 19 cases of the test file pass and exactly nine fail, as planned. With it, joined with main of 26 December, 354 unit, 66 integration and 21 end-to-end cases pass, none skipped.
- The orders of another machine: without the change exactly nine new cases fail, as planned. With it, joined with main of 26 December, 266 unit, 78 integration and 3 end-to-end cases pass, none skipped.

## 6b. Operator-surface quality

On the Work page the ordinary Approve stays first and unchanged. Under it stand the kind of question, a second button and one sentence that says what the wish does and does not do. No raw values or ids are added, and at 390 pixels nothing runs off the side.

## 6c. Delight the user

The person who is tired of the same everyday question can end it in the tap they make anyway. The ordinary Approve stays first and unchanged; the phrase, the second button and one sentence about what the wish does stand under it.

The pictures show made-up cards in Chrome on 26 December 2026, no real card and no real person.

A card that waits for approval, phone:

Before: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/before-asks-for-approval-390.png
After: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-asks-for-approval-390.png

A card that waits for approval, computer:

Before: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/before-asks-for-approval-1280.png
After: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-asks-for-approval-1280.png

The step before the approval with the wish, phone:

Before: none — new screen: this step belongs to the new button and did not exist.
After: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-confirm-390.png

The step before the approval with the wish, computer:

Before: none — new screen: this step belongs to the new button and did not exist.
After: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-confirm-1280.png

The lower end of the same step, with its buttons, phone:

Before: none — new screen: this step belongs to the new button and did not exist.
After: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-confirm-end-390.png

The answer after the approval with the wish, phone:

Before: none — new screen: this answer belongs to the new button and did not exist.
After: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-answer-390.png

The answer after the approval with the wish, computer:

Before: none — new screen: this answer belongs to the new button and did not exist.
After: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-answer-1280.png

The answer after a refusal, phone:

Before: none — new screen: this refusal belongs to the new button and did not exist.
After: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-refused-390.png

The answer after a refusal, computer:

Before: none — new screen: this refusal belongs to the new button and did not exist.
After: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-refused-1280.png

A finished card with the wish, and the button that takes it back, phone:

Before: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/before-finished-390.png
After: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-finished-390.png

A finished card with the wish, and the button that takes it back, computer:

Before: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/before-finished-1280.png
After: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-finished-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The wish is recorded only by a tap of the owner, the memory is read once at the start as before, and the two questions between machines are asked as often as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each change stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the wish on a card, 113 standards, eight possible points, all answered in the record, one run for the memory, 113 standards, three possible points, all answered in the record, one run for the orders of another machine, two possible points, both answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the page), each one opened:** upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/before-asks-for-approval-390.png, upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-asks-for-approval-390.png, upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/before-asks-for-approval-1280.png, upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-asks-for-approval-1280.png, upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-confirm-390.png, upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-confirm-1280.png, upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-confirm-end-390.png, upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-answer-390.png, upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-answer-1280.png, upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-refused-390.png, upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-refused-1280.png, upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/before-finished-390.png, upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-finished-390.png, upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/before-finished-1280.png, upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-finished-1280.png. The words, the order of the buttons and the answers are as the record says. On a computer the whole step before the approval fits on one screen, so after-confirm-end-1280.png is the same picture as after-confirm-1280.png. There is no picture of the step before the wish is taken back; its words are held by a test case.

## Agent proposes, operator approves

1. **Is the request filled in, so that the owner only approves?** Yes. The agent names the kind of question when it writes the card, and the field already holds that phrase. The owner presses one button; changing the phrase is possible and never needed.
2. **Who wrote the sentence that is approved?** The server and the page write every sentence about what the tap does. The phrase of the agent is shown as text in its own field. It is sent back with the tap, and a card whose phrase changed since is refused. The phrase gives no authority, so words in it can permit nothing.

## Member: A card can be approved with the wish not to be asked again about this kind of question

- **Harm:** an owner who approves an everyday step has no way to say that questions of this kind are not needed. The next agent opens the same kind of card again, because it only sees which cards were called not important.
- **Smallest change:** the agent names the kind of question in one line on the card. The owner can approve with that line, change it first, and take it back. Agents read it in the list they already read before they open a card.
- **Left out on purpose:** any permission, any rule that releases work, the approval itself, cards that spend, go outside the team, open access or belong to another person, and the iPhone app.

### Summary of the change

WorkCardStore.ts: a card may carry askKind, outside its material hash; an approve tap may carry the phrase shown and the phrase chosen; an unhold that names such an approval ends the wish. WorkBoardService.ts: offers the choice from a list of what is allowed, records it only with the PIN, lists the wishes in force. workBoardViews.ts and workBoardRoutes.ts: the fields for the page and for agents. mobilePermissionsRoutes.ts refuses the two fields by name, because the line the phone signs does not cover them. work.js and work-model.js: the phrase, the button, the words before and after, and the answer to a tap in the message line at the foot of the page when the opened card is gone. ui.js holds that line, moved unchanged from allowed.js, which now takes it from there. Tier 2, with a specification.

### Decision-point inventory

One place decides whether a card offers the choice (`askKindOffer`), and the same place refuses it everywhere else. Nothing reads the wish to release, approve or refuse work.

### 1. Over-block

A card without a named act, or whose phrase is already in force elsewhere, does not offer the choice. The ordinary Approve stays.

### 2. Under-block

An agent that does not read the list may ask again. No code stops it, because a refusal could hold back a decision that is needed.

### 3. Level-of-abstraction fit

Simplest sound route: the approval record already carries who, when and for which card. The wish belongs to that act, so it stands there and needs no store of its own.

### Framework generality

No difference: the card, the server and the page are the same for claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. The wish is a signal that agents read before they ask; it approves and permits nothing. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made by the change and no model call is added. Whether a new question is of a listed kind is judged by the agent that reads the list; when in doubt it writes the card.

### 5. Interactions

"Withdraw approval" ends both. An approval from the phone or from Telegram leaves a wish standing, because those buttons cannot express it. The list of reasons for "Not important" is unchanged. Other taps from an opened card also say "Done." or why they were refused, which was not visible before.

### 6. External surfaces

Two fields on the approve tap, one field on a card, one list beside the lessons, and on the Work page a phrase, a second button, one line on the card and one entry in its history. Every tap from an opened card now shows its answer at the foot of the page. The guide for agents says how to use it.

### 6b. Operator-surface quality

The ordinary Approve stays first and unchanged. The phrase and the second button stand below it, with one sentence that says what the wish does and does not do. No raw values or ids are added. At 390 pixels nothing runs off the side.

### 6c. Delight the user

The person who is tired of the same everyday question can end it in the tap they make anyway.

1. Clear visual hierarchy: Approve first, the wish below it.
2. One obvious next action: Approve, with the second button as the longer form of the same yes.
3. Calm spacing and type: the same fields and buttons as on the rest of the card.
4. No internal ids or raw formatting: the phrase and the sentences are plain words.
5. Polish matched across surfaces: phone and computer show the same words.

The pictures show made-up cards in Chrome on 26 December 2026. They show no real card and no real person.

A card that waits for approval. Phone

- Before: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/before-asks-for-approval-390.png

![Before: A card that waits for approval. Phone](shots/approve-and-do-not-ask-again-about-this-kind/before-asks-for-approval-390.png)

- After: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-asks-for-approval-390.png

![After: A card that waits for approval. Phone](shots/approve-and-do-not-ask-again-about-this-kind/after-asks-for-approval-390.png)

A card that waits for approval. Computer

- Before: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/before-asks-for-approval-1280.png

![Before: A card that waits for approval. Computer](shots/approve-and-do-not-ask-again-about-this-kind/before-asks-for-approval-1280.png)

- After: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-asks-for-approval-1280.png

![After: A card that waits for approval. Computer](shots/approve-and-do-not-ask-again-about-this-kind/after-asks-for-approval-1280.png)

The step before the approval with the wish. Phone

- Before: none — new screen: this step belongs to the new button and did not exist.

- After: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-confirm-390.png

![After: The step before the approval with the wish. Phone](shots/approve-and-do-not-ask-again-about-this-kind/after-confirm-390.png)

The step before the approval with the wish. Computer

- Before: none — new screen: this step belongs to the new button and did not exist.

- After: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-confirm-1280.png

![After: The step before the approval with the wish. Computer](shots/approve-and-do-not-ask-again-about-this-kind/after-confirm-1280.png)

The answer after the approval with the wish. Phone

- Before: none — new screen: this answer belongs to the new button and did not exist.

- After: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-answer-390.png

![After: The answer after the approval with the wish. Phone](shots/approve-and-do-not-ask-again-about-this-kind/after-answer-390.png)

The answer after the approval with the wish. Computer

- Before: none — new screen: this answer belongs to the new button and did not exist.

- After: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-answer-1280.png

![After: The answer after the approval with the wish. Computer](shots/approve-and-do-not-ask-again-about-this-kind/after-answer-1280.png)

The answer after a refusal. Phone

- Before: none — new screen: this refusal belongs to the new button and did not exist.

- After: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-refused-390.png

![After: The answer after a refusal. Phone](shots/approve-and-do-not-ask-again-about-this-kind/after-refused-390.png)

The answer after a refusal. Computer

- Before: none — new screen: this refusal belongs to the new button and did not exist.

- After: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-refused-1280.png

![After: The answer after a refusal. Computer](shots/approve-and-do-not-ask-again-about-this-kind/after-refused-1280.png)

A finished card with the wish. Phone

- Before: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/before-finished-390.png

![Before: A finished card with the wish. Phone](shots/approve-and-do-not-ask-again-about-this-kind/before-finished-390.png)

- After: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-finished-390.png

![After: A finished card with the wish. Phone](shots/approve-and-do-not-ask-again-about-this-kind/after-finished-390.png)

A finished card with the wish. Computer

- Before: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/before-finished-1280.png

![Before: A finished card with the wish. Computer](shots/approve-and-do-not-ask-again-about-this-kind/before-finished-1280.png)

- After: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-finished-1280.png

![After: A finished card with the wish. Computer](shots/approve-and-do-not-ask-again-about-this-kind/after-finished-1280.png)

The lower end of the step before the approval, with its buttons. Phone

- Before: none — new screen: this step belongs to the new button and did not exist.

- After: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-confirm-end-390.png

![After: The lower end of the step before the approval, with its buttons. Phone](shots/approve-and-do-not-ask-again-about-this-kind/after-confirm-end-390.png)

The step before the approval, which fits on one screen of a computer. the same picture as after-confirm-1280.png

- Before: none — new screen: this step belongs to the new button and did not exist.

- After: upgrades/side-effects/shots/approve-and-do-not-ask-again-about-this-kind/after-confirm-end-1280.png

![After: The step before the approval, which fits on one screen of a computer. the same picture as after-confirm-1280.png](shots/approve-and-do-not-ask-again-about-this-kind/after-confirm-end-1280.png)

### Agent proposes, operator approves

1. **Is the request filled in, so that the owner only approves?** Yes. The agent names the kind of question when it writes the card, and the field already holds that phrase. The owner presses one button; changing the phrase is possible and never needed.
2. **Who wrote the sentence that is approved?** The server and the page write every sentence about what the tap does. The agent's phrase is shown as text in its own field, marked as the kind of question, and stored as a value. It is sent back with the tap, and a card whose phrase changed since is refused. The phrase gives no authority, so words in it can permit nothing.

### 7. Multi-machine posture

The phrase stands in the approval record, which every machine of the agent already receives. A machine on an older version drops the two fields it does not know and keeps the card, its hash and the approval. Taking the wish back is stored as a release that names the approval; an older version reads it as the release of a hold that does not exist, so a finished card stays finished there.

### 8. Rollback cost

Revert the commit. Records already written stay valid, and the two fields are then ignored.

### Conclusion

The owner can say once that a kind of everyday question is not needed, and nothing else changes. Tried with made-up cards and seen in Chrome at two sizes on 26 December 2026. No time was measured.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts nothing by itself. It adds one read list and two fields on a tap by the owner.

### Evidence pointers

tests/unit/work-card-ask-kind.test.ts, tests/unit/console-work-ask-kind.test.ts, tests/integration/work-board-routes.test.ts, tests/e2e/work-card-closeout-alive.test.ts. Tried with made-up cards and seen in Chrome at two sizes on 26 December 2026. No time was measured.

### Seen before

- **Searched:** the store and the service of the cards, every place that reads or writes an approval, the list of reasons an agent reads before it opens a card, the signed tap of the phone, the buttons in Telegram, the Work page, the specifications and open changes.
- **Found:** the list of reasons for "Not important" already reaches agents, so the wish stands beside it. No place kept a wish of this sort. An older design with lasting permissions exists on paper; nothing of it is used here.
- **Not a repeat:** "Not important" closes a card and says why. This one approves a card and says that later questions of the kind are not needed.

### Constitution check

One completed run, 113 standards, eight possible points, all answered here; the code stays.

- **No Manual Work.** The list of wishes comes back by itself with the answer to every new card and with the lessons an agent reads before it opens one. What is left to the agent is to follow it. That is on purpose: a refusal by code could hold back a decision that is needed.
- **Intelligence Infers, Keywords Only Guard.** Two equal phrases are never taken as proof of equal intent, and no question is suppressed by code. Only the button that would record the same phrase a second time is left out, so that there is one place to take it back. An ordinary approval works as before.
- **Judgment Within Floors.** Money, messages to people and access are left out on purpose. There the question itself is the protection, and a wish not to be asked could be read as a permission.
- **Maturation Path.** Nothing starts by itself. The choice appears only on a card whose agent named the kind, works only by the owner's own tap, and one tap takes it back.
- **Cross-Machine Coherence.** A machine on an older build keeps the approval and does not show the wish, so an agent there may still ask. That is how it is today. It ends when that machine is updated.
- **Channel Parity.** The line that a phone signs does not cover the phrase, so a phone cannot record it yet, and the server refuses it by name instead of dropping it silently. Approving works everywhere as before. The record names this limit.
- **Live-User-Channel Proof Before Done.** Right, and the record says so: made-up cards, in Chrome, at a phone's width and a computer's. No claim is made that agents ask less; that shows only in use.
- **Phone and Face.** Approving with a phone and a face stays as it is. The wish is an extra on the Work page, which has always asked for the PIN.

### Second-pass review

**Reviewer:** Ladder Operations, which did not write the change, read the server, the store, both routes and the page. Identity and Security Levels read the meaning. One Decision Card read the words and looked at the pictures. Claude Builder Three wrote the change and this summary of the readings.

**Verdict:** PASS on the code and on the meaning, on 26 December 2026, by reading. The proof is in the runs named in this record, not in this reading.

1. Only the owner records the wish, with the PIN, on the Work page. The phone refuses the two fields by name, because the line it signs does not cover them.
2. The choice comes from a list of what is allowed. A card without a named act, or one that spends, goes outside the team, opens access or belongs to another person, never shows it.
3. If the phrase on the card changed since the owner saw it, nothing is recorded, the approval included.
4. No rule that releases work reads the wish. Agents are told to skip only the separate question and to write the card whenever the owner needs to decide or approve.
5. Taking it back on a finished card leaves the card finished, also on an older version.
6. A second reading found that the wish could be in force on two cards, and that the page then said too early that it had ended. The same phrase is no longer offered twice, and where the owner typed it twice, the page names the other card before and after the tap.
7. The history of a card now has its own words for taking the wish back.
8. A third reading found that a card told every reader the title of the other card that carries the same wish. That card may belong to a conversation this reader may not open. Now only the owner and the agent get the title, and a case checks the whole answer for a team member.
9. The run with all related tests found that the answer to a tap from an opened card could not be seen, because the confirm step had taken the place of the card. The answer now stands in the message line at the foot of the page. Cases cover a recorded wish, a wish that was not recorded, a refusal and an ordinary approval.

All pictures of this record, taken and looked through by the builder: before-asks-for-approval-390.png, after-asks-for-approval-390.png, before-asks-for-approval-1280.png, after-asks-for-approval-1280.png, after-confirm-390.png, after-confirm-1280.png, after-answer-390.png, after-answer-1280.png, after-refused-390.png, after-refused-1280.png, before-finished-390.png, after-finished-390.png, before-finished-1280.png, after-finished-1280.png, after-confirm-end-390.png, after-confirm-end-1280.png.

Tier 1. Runtime file: src/core/WorkCardStore.ts, src/core/WorkBoardService.ts, src/core/workBoardViews.ts, src/server/workBoardRoutes.ts, src/server/mobilePermissionsRoutes.ts, src/data/awareness/work-board-cards-instead-of-asking.md, dashboard/console/work.js, dashboard/console/work-model.js, dashboard/console/ui.js, dashboard/console/allowed.js, dashboard/console/console.css. Test file: tests/unit/work-card-ask-kind.test.ts, tests/unit/console-work-ask-kind.test.ts, tests/integration/work-board-routes.test.ts, tests/e2e/work-card-closeout-alive.test.ts.

- **Harm removed.** An owner who approves an everyday step has no way to say that questions of this kind are not needed. The next agent opens the same kind of card again, because it only sees which cards were called not important.
- **Smallest change.** The agent names the kind of question in one line on the card. The owner can approve with that line, change it first, and take it back. Agents read it in the list they already read before they open a card.
- **Left out on purpose.** Any permission, any rule that releases work, the approval itself, cards that spend, go outside the team, open access or belong to another person, and the iPhone app.
- **Over-block and under-block.** A card without a named kind of act does not offer the choice, even where it would be harmless. A phrase that is already in force on another card is not offered a second time; the owner can still approve in the ordinary way.
- **Failure.** If the phrase is empty, too long or no longer the one on the card, nothing is recorded, the approval included, and the page says why. If the server keeps the approval but not the wish, the page says that the wish was not recorded. These answers stand in the message line at the foot of the page when the opened card is no longer there.
- **Does the server wait?** No new wait. The list of wishes is read from the cards already in memory.
- **Layer and authority.** No authority changes. The wish is a signal that agents read before they ask; it approves and permits nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The phrase stands in the approval record, which every machine of the agent already receives. A machine on an older version drops the two fields it does not know and keeps the card, its hash and the approval. Taking the wish back is stored as a release that names the approval; an older version reads it as the release of a hold that does not exist, so a finished card stays finished there.
- **External surfaces.** Two fields on the approve tap, one field on a card, one list beside the lessons, and on the Work page a phrase, a second button, one line on the card and one entry in its history. Every tap from an opened card now shows its answer at the foot of the page. The guide for agents says how to use it.
- **Rollback.** Revert the commit. Records already written stay valid, and the two fields are then ignored.

### Seen before

- **Searched:** the store and the service of the cards, every place that reads or writes an approval, the list of reasons an agent reads before it opens a card, the signed tap of the phone, the buttons in Telegram, the Work page, the specifications and open changes.
- **Found:** the list of reasons for "Not important" already reaches agents, so the wish stands beside it. No place kept a wish of this sort. An older design with lasting permissions exists on paper; nothing of it is used here.
- **Not a repeat:** "Not important" closes a card and says why. This one approves a card and says that later questions of the kind are not needed.

### Constitution check

One completed run, 113 standards, eight possible points, all answered here; the code stays.

- **No Manual Work.** The list of wishes comes back by itself with the answer to every new card and with the lessons an agent reads before it opens one. What is left to the agent is to follow it. That is on purpose: a refusal by code could hold back a decision that is needed.
- **Intelligence Infers, Keywords Only Guard.** Two equal phrases are never taken as proof of equal intent, and no question is suppressed by code. Only the button that would record the same phrase a second time is left out, so that there is one place to take it back. An ordinary approval works as before.
- **Judgment Within Floors.** Money, messages to people and access are left out on purpose. There the question itself is the protection, and a wish not to be asked could be read as a permission.
- **Maturation Path.** Nothing starts by itself. The choice appears only on a card whose agent named the kind, works only by the owner's own tap, and one tap takes it back.
- **Cross-Machine Coherence.** A machine on an older build keeps the approval and does not show the wish, so an agent there may still ask. That is how it is today. It ends when that machine is updated.
- **Channel Parity.** The line that a phone signs does not cover the phrase, so a phone cannot record it yet, and the server refuses it by name instead of dropping it silently. Approving works everywhere as before. The record names this limit.
- **Live-User-Channel Proof Before Done.** Right, and the record says so: made-up cards, in Chrome, at a phone's width and a computer's. No claim is made that agents ask less; that shows only in use.
- **Phone and Face.** Approving with a phone and a face stays as it is. The wish is an extra on the Work page, which has always asked for the PIN.

### Framework generality

No difference: the card, the server and the page are the same for claude-code, codex-cli and gemini-cli.

## Member: One line the store cannot hold no longer switches the conversation memory off

- **Harm:** when the server starts, it reads the logs of all messages into its conversation memory. If one line held a true or false where text belongs, the database refused it, the whole reading ended, and the server ran on without summaries and without search. The next start met the same line. One agent reported this 58 times in June 2026. The same gap is in the code of today.
- **Smallest change:** one condition in the function that decides about each line: when a value is neither text nor a number nor missing, the line is skipped and counted, like a line without text.
- **Left out on purpose:** the second repair of the database program at the start, which was named in the same report. It is reached only after the first repair has failed, and it would only repeat the same step. How a line gets into the log, and the way a new message goes straight into the memory, are not changed either.

### Summary of the change

parseLogLine returns missing-fields when one of the ten values the database takes from a line is neither text nor a number nor missing. The import and the count before a rebuild use this same function. Tier 1.

### Decision-point inventory

One: whether a line can be stored. The function decided that before; it now also looks at the kind of the value.

### 1. Over-block

A whole message is left out because of a wrong name, see above. The alternative, storing it without the name, would hide that something is wrong with the line.

### 2. Under-block

A value that is text but makes no sense, such as a time that is no time, is stored as before.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that decides about a line, because the rebuild trusts its count before it deletes.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the memory is filled in the same way for each.

### 4. Signal and authority

None is touched. A skipped line gives nobody a right and takes none. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The rebuild counts and restores with the same rule, so it cannot promise more than it restores. If a restore fails for another reason, the rows are put back as before.

### 6. External surfaces

None. No page, route or setting changes.

### 7. Multi-machine posture

Each machine reads its own logs into its own memory, as before. Nothing is sent between machines.

### 8. Rollback cost

Revert the commit. Nothing is stored in a new form.

### Conclusion

One bad line costs that line and not the whole memory. Tried on 26 December 2026 in an empty database with the same database package: the words of the 58 reports come from true or false in a field, or from a list that holds such a value. Which field it was is not known.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer.

### Evidence pointers

tests/unit/topic-rebuild-aborted-restore.test.ts. Tried on 26 December 2026 in an empty database with the same database package: the words of the 58 reports come from true or false in a field, or from a list that holds such a value. Which field it was is not known.

### Seen before

- **Searched:** every place that reads the logs into the memory, both ways a line is stored, the rebuild, everything that writes such a line, the reports, the tests, what has landed on this file, and open changes.
- **Found:** the same function already skips a line without a time, because such a line had once emptied a memory during a rebuild. It asked whether a value is there, not whether it can be stored.
- **Differs:** the earlier repair closed the missing value; this one closes the value of the wrong kind, in the same place.

### Constitution check

One completed run, 113 standards, three possible points, all answered here; the code stays.

- **Is a whole message lost because of a mere name?** It is left out of the memory and stays in the log file. The record says so. Storing it without the name would hide that the line is damaged. A list with a single value was stored before and is left out now; that is on purpose and is said openly.
- **Why does each machine read only its own logs?** That was so before and is not changed here. This change decides one thing: what happens to a line the database refuses.
- **Is it shown that the start survives such a line?** The cases run the import and the rebuild themselves on a real database file: every line around the bad one is stored, and nine of them fail without the change. No case starts a whole server with such a line, and the original line of June is not at hand. The record does not claim more.

### Second-pass review

**Reviewer:** No Security Stalls, which did not build the change and read the code.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The ten values that are checked are all that both ways of storing a line take from it. The sender mark, the mark for forwarded messages and the origin are turned into plain values before.
2. The rebuild counts with the same function before it deletes, so it cannot promise more than it restores.
3. A skipped line is counted and stands in the log of the server.
4. A message with a wrong value in a mere name is skipped whole. It stays in the log file.
5. The cause is known by the words of the error, the field is not. The record says so.
6. A list with a single value was stored before and is skipped now. That is on purpose and is said openly.

Tier 1. Runtime file: src/memory/TopicMemory.ts. Test file: tests/unit/topic-rebuild-aborted-restore.test.ts.

- **Harm removed.** When the server starts, it reads the logs of all messages into its conversation memory. If one line held a true or false where text belongs, the database refused it, the whole reading ended, and the server ran on without summaries and without search. The next start met the same line. One agent reported this 58 times in June 2026. The same gap is in the code of today.
- **Smallest change.** One condition in the function that decides about each line: when a value is neither text nor a number nor missing, the line is skipped and counted, like a line without text.
- **Left out on purpose.** The second repair of the database program at the start, which was named in the same report. It is reached only after the first repair has failed, and it would only repeat the same step. How a line gets into the log, and the way a new message goes straight into the memory, are not changed either.
- **Over-block and under-block.** A message whose text is fine but whose sender name is of the wrong kind is left out whole, not only the name. It stays in the log file. A list with a single value was stored before and is left out now; nobody is known to write one.
- **Failure.** The number of skipped lines stands in the log of the server as missing_fields. The memory stays on.
- **Does the server wait?** No. It is one comparison per line.
- **Layer and authority.** None is touched. A skipped line gives nobody a right and takes none. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads its own logs into its own memory, as before. Nothing is sent between machines.
- **External surfaces.** None. No page, route or setting changes.
- **Rollback.** Revert the commit. Nothing is stored in a new form.

### Seen before

- **Searched:** every place that reads the logs into the memory, both ways a line is stored, the rebuild, everything that writes such a line, the reports, the tests, what has landed on this file, and open changes.
- **Found:** the same function already skips a line without a time, because such a line had once emptied a memory during a rebuild. It asked whether a value is there, not whether it can be stored.
- **Differs:** the earlier repair closed the missing value; this one closes the value of the wrong kind, in the same place.

### Constitution check

One completed run, 113 standards, three possible points, all answered here; the code stays.

- **Is a whole message lost because of a mere name?** It is left out of the memory and stays in the log file. The record says so. Storing it without the name would hide that the line is damaged. A list with a single value was stored before and is left out now; that is on purpose and is said openly.
- **Why does each machine read only its own logs?** That was so before and is not changed here. This change decides one thing: what happens to a line the database refuses.
- **Is it shown that the start survives such a line?** The cases run the import and the rebuild themselves on a real database file: every line around the bad one is stored, and nine of them fail without the change. No case starts a whole server with such a line, and the original line of June is not at hand. The record does not claim more.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the memory is filled in the same way for each.

## Member: The orders of another machine are read signed

- **Harm removed.** When several machines work together, the leading one asks the others for their orders and for what they already reminded of, so that a late order is found and nobody is reminded twice. These two questions still carried the access key of the machine that asks. A machine with a key of its own refuses that, rightly. Counted on one of our machines on 26 December 2026: 60 refused questions from 10:00 to 11:00, and between 30 and 48 in each hour from 02:00 to 10:00. The orders of that machine are then missing from the list of late orders.
- **Smallest change.** The two questions join the list of questions that machines sign and answer for each other, each with its exact address. The list of orders may only be asked for one page at a time.
- **Left out on purpose.** The secrets page of the app, the spend and token summaries and the list of initiatives still go the old way; each needs its own reading of what may be asked. Changes to an order are not on this list and never were: they go their own signed way.

### Over-block and under-block

none known. The same two addresses with any other addition are refused before anything is sent; no part of the program asks them that way. A page holds at most 2,000 orders. If orders became more than twice as long on average as today, a page could pass the 4 MiB that a signed answer may hold; the machine is then named as not read.

### Failure modes

If a signed question is refused, too slow or too large, that machine is named as not read in the line that says which machines were asked, as today; an unread list of reminders can at most repeat one notice, as today. No key is sent instead.

### Class-Closure Declaration

`unbounded-self-action`: closure guard, n/a. No new loop, timer or retry; the questions are asked as often as before.

### Signal vs authority

No new decision and no new permission. See docs/signal-vs-authority.md.

### Multi-machine posture

This is about several machines. The machine that answers needs this version too: an older one does not know the question, and its orders are missing until it is updated, as they are today.

### Team posture

No person gets anything new. The readers are the paired machines of one and the same agent, the ones that could ask these two questions with their key before; an unpaired machine and another agent get nothing.

### Rollback cost

Revert the commit. Nothing is stored differently.

### Seen before

- **Searched:** the earlier changes that made reads between machines signed, the one that cut the list of orders into pages, and open changes that touch the same list.
- **Found:** several earlier changes moved other questions to the signed way; the last one left these two out by name, because the list of orders was too long. The change after it cut that list into pages.
- **Differs:** this is the step both of them named as the next one.

### Constitutional review

One run on this record on 26 December 2026, completed, with two possible findings.

- **Judgment Within Floors (2,000 orders a page).** The number is not new: it came with the step before this one, which cut the list into pages, and it limits a page, not the list; the asking side reads on until the last page. Measured on this finding on our leading machine, the one with the most orders: the list fills two pages, the larger 1.87 MiB of the 4 a signed answer may hold, 981 bytes for an average order. A page cut by size instead of by number would be the next step if orders grew to twice that length; it is written down as a limit, and such a machine is named as not read, not silently left out.
- **An Instar Agent Always Serves a Team.** Right about the wording, which said only that there is no new permission; the record now says who reads what. The readers are the paired machines of one and the same agent, the same ones that could ask these questions with their key before. No person gets anything new: what a member of a team sees of an order is decided where it is shown, and that is not touched.

### Second-pass review

**Reviewer:** No Security Stalls, which did not write the change

Code read by a non-author before the seal: PASS. Both questions only read and never ask further machines; the page of 2,000 orders and the list of reminders were passed through the same redaction as the signed answer on real data and came out unchanged; a machine that refuses or is older is named as not read. Nothing more can go with the harm still gone.

### Framework generality

The change is framework-agnostic: it is about messages between computers and has no branch on claude-code, codex-cli or gemini-cli.

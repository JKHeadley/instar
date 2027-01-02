- **Harm:** on such a card the answer buttons stood beside Approve. The server offers the phone only for the step a card waits for, which is the approval. So a person who tapped an answer was asked for a typed code, although the same person can decide on the phone with Face ID. Seen on 1 January 2027 in a trial walk with an invented card, which stopped there.
- **Smallest change:** one condition in the list of buttons and one line of text. The special layout for a card with both, a link and its style are gone.
- **Left out on purpose:** a question on a card that is on hold can still be answered on the page and is not offered on the phone yet; that is a change of its own, ordered on 1 January 2027, with its way named by 4 January. The rule of the server stays: an answer never counts as the approval.

# Side-Effects Review — Group: a card that waits for approval shows Approve first and its question after it

**Version / slug:** `group-approve-first-then-the-question`

**Change class:** correction — corrects: observed: a tap on an answer beside Approve ended at a typed code although the phone can decide — surface: the Work Board of the web page

## Summary of the change

work-model.js leaves out the answer while a card waits for its approval, and gives the one line that names the question. work.js puts this line under the buttons and loses the layout for both at once.

## Composition

The single member is upgrades/side-effects/approve-first-then-the-question.md, with its plain record upgrades/side-effects/approve-first-then-the-question.eli16.md and its release fragment upgrades/next/approve-first-then-the-question.md.

## Decision-point inventory

Whether the page offers an answer: not while the card waits for its approval. The server takes or refuses a tap by its own rules, as before.

## 1. Over-block

On a card that waits for approval no answer can be given with a button before the approval. Nothing is lost by this: the server counts such an answer only as an answer, and the work does not start before the approval.

## 2. Under-block

A question on a card that is on hold still shows its answers without the offer of the phone.

## 3. Level-of-abstraction fit

Simplest sound route: the page only shows what the server can take at that moment; the decision stays with the server.

## Framework generality

Only the web page changes, so it is the same for every program a session runs in. A card on the Work Board can wait for the approval of a person and have a question for that person at the same time.

## 4. Signal and authority

It gives no new right and takes none away. An answer never counts as an approval; that rule and its test in the server are untouched. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

A phone request for an answer goes through the same list of buttons, so the page cannot ask the phone for an answer before the approval. The server would refuse that too.

## 6. External surfaces

The Work Board of the web page: the tile and the opened card.

## 6b. Operator-surface quality

The card has one task: get the one decision that is due. Approve is the only filled button, and the line under it says what comes next. Agent proposes, operator approves: nothing starts before the approval, and an answer is never taken for it.

## 6c. Delight the user

A person decides one thing, then the next. On a card that needs approval the person stays on the phone for both. The pictures come from a real browser with an invented card.

1. Clear visual hierarchy: one filled button, and the question that follows stands quietly under it.
2. One obvious next action: Approve.
3. Calm spacing and type: the opened card is shorter than before.
4. No internal ids or raw formatting: words only.
5. In a narrow window the line breaks and nothing runs out of the page.

Two cards that wait for approval and have a question, narrow

- Before: upgrades/side-effects/shots/approve-first-then-the-question/before-tile-390.png

![Before: Two cards that wait for approval and have a question, narrow](shots/approve-first-then-the-question/before-tile-390.png)

- After: upgrades/side-effects/shots/approve-first-then-the-question/after-tile-390.png

![After: Two cards that wait for approval and have a question, narrow](shots/approve-first-then-the-question/after-tile-390.png)

Two cards that wait for approval and have a question, wide

- Before: upgrades/side-effects/shots/approve-first-then-the-question/before-tile-1280.png

![Before: Two cards that wait for approval and have a question, wide](shots/approve-first-then-the-question/before-tile-1280.png)

- After: upgrades/side-effects/shots/approve-first-then-the-question/after-tile-1280.png

![After: Two cards that wait for approval and have a question, wide](shots/approve-first-then-the-question/after-tile-1280.png)

The first of them, opened, narrow

- Before: upgrades/side-effects/shots/approve-first-then-the-question/before-opened-390.png

![Before: The first of them, opened, narrow](shots/approve-first-then-the-question/before-opened-390.png)

- After: upgrades/side-effects/shots/approve-first-then-the-question/after-opened-390.png

![After: The first of them, opened, narrow](shots/approve-first-then-the-question/after-opened-390.png)

The first of them, opened, wide

- Before: upgrades/side-effects/shots/approve-first-then-the-question/before-opened-1280.png

![Before: The first of them, opened, wide](shots/approve-first-then-the-question/before-opened-1280.png)

- After: upgrades/side-effects/shots/approve-first-then-the-question/after-opened-1280.png

![After: The first of them, opened, wide](shots/approve-first-then-the-question/after-opened-1280.png)

The next step with this change, narrow: before the approval and after it

- Before: upgrades/side-effects/shots/approve-first-then-the-question/after-tile-390.png

![Before: The next step with this change, narrow: before the approval and after it](shots/approve-first-then-the-question/after-tile-390.png)

- After: upgrades/side-effects/shots/approve-first-then-the-question/after-approved-tile-390.png

![After: The next step with this change, narrow: before the approval and after it](shots/approve-first-then-the-question/after-approved-tile-390.png)

The same step on the opened card, narrow: before the approval and after it

- Before: upgrades/side-effects/shots/approve-first-then-the-question/after-opened-390.png

![Before: The same step on the opened card, narrow: before the approval and after it](shots/approve-first-then-the-question/after-opened-390.png)

- After: upgrades/side-effects/shots/approve-first-then-the-question/after-approved-opened-390.png

![After: The same step on the opened card, narrow: before the approval and after it](shots/approve-first-then-the-question/after-approved-opened-390.png)

## 7. Multi-machine posture

The page reads the card from the machine it is connected to, as before. No state is stored and nothing is sent between machines.

## 8. Rollback cost

Reverting the commit brings the answers back beside Approve. No stored data changes.

## Conclusion

One step at a time on a card. On a card that needs your approval, each step can be done on the phone. To be looked at after the installation: one invented card with both, on the real page; approve it, then answer it, and the phone is offered each time.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The line goes as soon as the card is approved.

## Evidence pointers

tests/unit/console-work-brief.test.ts, tests/unit/console-work-model.test.ts. To be looked at after the installation: one invented card with both, on the real page; approve it, then answer it, and the phone is offered each time.

## Seen before

**Searched before building:** the earlier change that put the question of a card next to its answer buttons, the list of states for which the server offers the phone, and the tests of both. **Found and used again:** the one function that lists the buttons of a card. The tile, the opened card and the request to the phone all ask it, so one condition is enough for all three.

How it behaves now:

- **A card that waits for approval and has a question** shows Approve. Under it stands "After you approve, this question follows:" with the question. If the question is already the title or the request of the card, the line says "You can answer this after you approve."
- **After the approval** the same card waits for the answer. It shows the answers, and the phone is offered for them like for every card that waits for an answer.
- **The agent's own work that nobody has approved yet** follows the same rule. There a person can no longer answer first and approve later; the person approves, or writes in the chat of the card. Its approval is not offered on the phone, as before.
- **A card only the phone can approve** has no Approve on this page and gets no such line.
- **Limit:** a question on a card that is on hold keeps its answer buttons here, without the offer of the phone.
- **What the owner has to do:** nothing.

## Constitution check

The check was completed in one run on this record on 1 January 2027, against 113 standards. The run named four points. None changed the code; each is answered here.

- **An answer before the approval is no longer offered.** Kept, because of a harm that was really seen: on 1 January 2027 a trial walk with an invented card stopped at a typed code, after a tap on an answer that stood beside Approve. The question stays readable before the approval, so it can still help the person to decide, and the chat of the card is open for words of any kind.
- **A question on a card that is on hold.** This change does not touch it, and the limit is named above. The same rule for that card is ordered as a change of its own; its owner names the way by 4 January 2027.
- **Both steps on the phone.** The pictures now also show the same card after its approval. That the phone is offered for the approval and then for the answer is held by an existing test of the real server route, which this change leaves as it is. For the agent's own work that nobody has approved yet, the approval is not offered on the phone, as before. The step with a face or a fingerprint belongs to the app and is not changed here.
- **The look after the installation.** It stands in the list of owed looks with its owner: one invented card, first approved, then answered, with the phone offered each time.

## Second-pass review

**Reviewer:** echo-claude-builder-three, not the author
**Verdict:** CODE PASS on 1 January 2027, by reading, without running tests, read on 68739fea0ce939667d07eef6d3245d072331fc0b

- The reviewer had found the fault in a trial walk and had named this way as one of two possible ones; the reviewer wrote no line of it.
- Read: all added and removed lines, every place that asks for the list of buttons, the order of states in the server and the list of steps the phone takes.
- The answer is left out only while a card waits for approval or has not been approved yet. A card on hold and a finished card keep it.
- The page can no longer ask the phone for an answer before the approval; that fits the rule of the server.
- Cards with which a person closes a project need no approval and keep their answers.
- The removed link, its style and its helper have no other user.
- Named by the reviewer for this paper: the rule also holds for the agent's own work that nobody has approved yet.
- **Pictures reviewed (echo-instar-dashboard-makeover):** upgrades/side-effects/shots/approve-first-then-the-question/after-approved-opened-390.png, upgrades/side-effects/shots/approve-first-then-the-question/after-approved-tile-390.png, upgrades/side-effects/shots/approve-first-then-the-question/after-opened-1280.png, upgrades/side-effects/shots/approve-first-then-the-question/after-opened-390.png, upgrades/side-effects/shots/approve-first-then-the-question/after-tile-1280.png, upgrades/side-effects/shots/approve-first-then-the-question/after-tile-390.png, upgrades/side-effects/shots/approve-first-then-the-question/before-opened-1280.png, upgrades/side-effects/shots/approve-first-then-the-question/before-opened-390.png, upgrades/side-effects/shots/approve-first-then-the-question/before-tile-1280.png, upgrades/side-effects/shots/approve-first-then-the-question/before-tile-390.png. Approve comes first, the question under it, and no answer button while the approval is pending. After the approval the card shows the question with its two answers and no Approve button, the same as before this change.
- The head 719fb049b6f6e64e9f4c29c783a58a20f64e69b0 differs from the one read in one line of an older test, which now uses a card that is approved; the page files are equal.

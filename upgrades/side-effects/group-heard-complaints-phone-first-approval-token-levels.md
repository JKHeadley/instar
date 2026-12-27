# Side-Effects Review — Group: a complaint put as a question is heard, cards go to the phone first and account levels by own token

**Version / slug:** `group-heard-complaints-phone-first-approval-token-levels`

**Change class:** capability — ladder: not applicable: a reading only, shown in the log beside the one that exists

1. **Harm, one per member:** (1) The agent listens for messages that say something went wrong, so that it can learn from them. The listener asked its question too narrowly: a complaint in the form of a question often counted as an ordinary message, and a wish for one single task could count as a standing rule. And a learning step that ran out of time was thrown away, although a waiting list for such cases exists. (2) The owner who presses Approve on a computer has to remember and type a PIN, although the phone beside the keyboard could decide the same card. Two gaps stood behind it: the phone could approve a card that spends money without naming a sum, and a card that was already decided took a second yes. (3) An agent with several Claude accounts picks the one with room and reads the weekly level of each with its stored sign-in. Such a sign-in ends after a while and a person has to sign in again. The long-lived token of an account is refused by the usage page, so an account that has only this token has no level.
2. **Smallest change:** (1) Three of the four texts in the one question, and one condition that sends a timeout to the waiting list that is already there. LIVE: on with the installation. (2) One notice opens exactly this card on the phone, and a sheet on the page waits and reads the card. The decision is the one the phone could already make. LIVE: on with the installation. (3) For an account that is named in the setup, the poller makes one very small call with the token of that account and reads the level from the message that Claude Code prints beside each answer. The level is written into the log beside the other one and is kept only when the stored sign-in gave none. LIVE: on with the installation; without an entry in the setup nothing is read.
3. **Left out:** (1) The check with both orders, the threshold, the text for an unclear message, the instruction for the learning step and the limits of the waiting list. (2) The page gets no proof and no lasting right from the phone. Cards only the phone may decide keep their line of words. A phone that is paired on another machine of the agent is not offered here. (3) Sessions still start with the stored sign-in. Nothing is signed in, ended or switched because of this reading. An account without an entry is read as before.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A question can be a complaint; a slow learning step is tried again | group-heard-complaints-phone-first-approval-token-levels.md | upgrades/side-effects/heard-complaints-phone-first-approval-token-levels.eli16.md |
| The phone first, the PIN as the quiet second way | group-heard-complaints-phone-first-approval-token-levels.md | upgrades/side-effects/heard-complaints-phone-first-approval-token-levels.eli16.md |
| A named account is also read with its long-lived token | group-heard-complaints-phone-first-approval-token-levels.md | upgrades/side-effects/heard-complaints-phone-first-approval-token-levels.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one hears a complaint that is put as a question and tries a slow learning step again, one lets the owner approve a card on the paired phone, with the PIN as backup and one reads the level of a named account also with its own token, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the listener a revert does. For the phone on the Work page a revert does. For the second reading, taking the entry out of the setup does.

## Side-effects questions

1. **Over-block:** A question that only sounds like a complaint may be counted as one. Cards made before this change that spend money and do not name action, amount and recipient take the PIN until the agent adds these lines. After ten notices in an hour no further one is sent; the cards still wait in the app and the PIN works. A wrong entry in the setup only means that no second reading of an account is made.
2. **Under-block:** A very hidden complaint can still be missed. Any caller with the key of the agent can cause a notice for a card that really waits; it carries fixed words, gives no right and is limited. How the message looks for an account that has used up its week was not measured, because none had. A level can be up to 15 minutes old, like every other one.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The listener writes down an answer and has no power over a message or a session. Agent proposes, operator approves: the agent wrote the card, and only the phone or the PIN of the owner decides it. The notice opens a card and gives no right. The token is taken from the encrypted vault by its exact name and is only in the environment of the one small call. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The waiting list for learning steps is emptied by the same job as before, with the same limit on attempts and the same expiry. After a notice for a card, ordinary notices to the same phone wait their two minutes as after any other. A reading with the token never changes whether an account counts as signed in, and never opens a sign-in page.
6. **External surfaces:** The answers on GET /corrections/jev-shadow follow the new texts; After Continue on a card the page offers the phone first; one request, POST /work-board/cards/:id/ask-phone, sends one notice to the phone; The second reading of a named account stands in the log and in no page or message.
7. **Multi-machine posture:** Each machine listens to the messages it receives; the waiting list stays local. Each machine counts its own notices for cards and reaches the phones paired with it; the card itself is the same on every machine. The entry for the token stands in the setup of one machine and is not sent to others; the token stays in the vault of that machine.
8. **Rollback cost:** revert the commit, or one member's files. The question has its old texts and a timeout is dropped again. The PIN alone is back; the few times left in the file of the notices are ignored. The entry in the setup is no longer read.

## Framework generality

The question is the same for every framework; the two timeout names cover the Codex runner and the common error of the adapters. The offer of the phone does not depend on a framework. The second reading is for Claude accounts only, because the token and the message belong to Claude Code; for the other frameworks nothing changes.

## Self-action

unbounded-self-action: a learning step that ran out of time is tried again from the existing waiting list, within its limit on attempts and its expiry; and the existing poller makes one small call more for each account that is named in the setup, at most one at a time; one notice goes to the phone for each press of the owner, once a minute for a card and ten in an hour.

## Tests

- With the new tests on the old code, joined with main, 64 of 67 cases of the two test files pass and exactly the three planned ones fail. With the change, joined with main, on 27 December 2026 all 690 cases of 34 files pass: 607 unit, 55 integration and 28 end to end, none skipped.
- With the new tests on the old code, joined with main, 62 of 84 cases of the five test files pass and exactly the 22 planned ones fail. With the change, joined with main, on 27 December 2026 all 2,273 cases of 127 files pass: 1,932 unit, 275 integration and 66 end to end, none skipped.
- With the new tests on the old code neither of the two test files loads, because both test a source file that this change adds; that red was named before the run. With the change, joined with main, on 27 December 2026 all 3,225 cases of 249 files pass: 2,487 unit, 476 integration and 262 end to end, none skipped.

## 6b. Operator-surface quality

The listener has no screen. The sheet shows what the card asks, then “Approve on your phone” as the one strong button and “Use your PIN instead” as the quiet one. The reading of a level has no screen.

## 6c. Delight the user

One press, one look at the phone, and the card is decided.

The pictures come from a real browser with invented content.

The step after Continue, phone:

Before: upgrades/side-effects/shots/card-on-phone/old-sheet-390.png
After: upgrades/side-effects/shots/card-on-phone/new-sheet-390.png

While the phone decides, phone:

Before: upgrades/side-effects/shots/card-on-phone/old-sheet-390.png
After: upgrades/side-effects/shots/card-on-phone/new-waiting-390.png

Decided on the phone, phone:

Before: upgrades/side-effects/shots/card-on-phone/old-sheet-390.png
After: upgrades/side-effects/shots/card-on-phone/new-decided-390.png

The card changed meanwhile, phone:

Before: upgrades/side-effects/shots/card-on-phone/old-sheet-390.png
After: upgrades/side-effects/shots/card-on-phone/new-changed-390.png

The step after Continue, computer:

Before: upgrades/side-effects/shots/card-on-phone/old-sheet-1280.png
After: upgrades/side-effects/shots/card-on-phone/new-sheet-1280.png

While the phone decides, computer:

Before: upgrades/side-effects/shots/card-on-phone/old-sheet-1280.png
After: upgrades/side-effects/shots/card-on-phone/new-waiting-1280.png

Decided on the phone, computer:

Before: upgrades/side-effects/shots/card-on-phone/old-sheet-1280.png
After: upgrades/side-effects/shots/card-on-phone/new-decided-1280.png

The card changed meanwhile, computer:

Before: upgrades/side-effects/shots/card-on-phone/old-sheet-1280.png
After: upgrades/side-effects/shots/card-on-phone/new-changed-1280.png

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop or timer is added to the server. The existing waiting list also takes a learning step that ran out of time, within its limit on attempts and its expiry. The existing poller makes at most one more small call for each named account in a round; it ends by itself or is ended after 30 seconds, and a refusal is asked once more, then not again. The page reads an open card again until it is decided, for at most ten minutes while its sheet is open. A learning step that ran out of time is tried again from the waiting list, within its existing limit on attempts and its expiry. While its sheet is open, the page reads the card again for at most ten minutes; closing the sheet ends that. The poller that reads all levels every 15 minutes makes at most one more small call for each named account; each ends by itself or is ended after 30 seconds.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** The waiting list already took a used-up quota; a timeout did not match its condition. The phone could already decide the same card, but nothing on the page led there. The usage page refuses a long-lived token; the message beside each answer had no reader.

## Constitution check

Checked for each change on 26 or 27 December 2026 (one run for the listener; one run for the card; one run for the reading of a level), every run completed; every point is answered in the member's record: One completed run on 27 December 2026, four possible points, all answered in the record of the change., One completed run on 27 December 2026, five possible points, all answered in the record of the change, One completed run on 27 December 2026, six possible points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

**Pictures reviewed (One Decision Card, who did not build the change), each one opened:** upgrades/side-effects/shots/card-on-phone/old-sheet-390.png, upgrades/side-effects/shots/card-on-phone/new-sheet-390.png, upgrades/side-effects/shots/card-on-phone/new-waiting-390.png, upgrades/side-effects/shots/card-on-phone/new-decided-390.png, upgrades/side-effects/shots/card-on-phone/new-changed-390.png, upgrades/side-effects/shots/card-on-phone/old-sheet-1280.png, upgrades/side-effects/shots/card-on-phone/new-sheet-1280.png, upgrades/side-effects/shots/card-on-phone/new-waiting-1280.png, upgrades/side-effects/shots/card-on-phone/new-decided-1280.png, upgrades/side-effects/shots/card-on-phone/new-changed-1280.png. Work page before: the sheet asks for the PIN alone. After: the sheet shows the card with action, amount and recipient, then “Approve on your phone” and “Use your PIN instead”; while it waits it says “Waiting for your phone. Tap the notice, check the card and confirm there.”; then the card stands under With the agent and the page says “Decided on your phone.”; a changed card stays and says “This card changed. Read it again before you decide.” At phone width a long card scrolls behind the buttons, which stay in sight.

## Member: A complaint put as a question is heard

- **Harm:** the agent listens for messages that say something went wrong, so that it can learn from them. The listener asked its question too narrowly: a complaint in the form of a question often counted as an ordinary message, and a wish for one single task could count as a standing rule. Besides that, a learning step that ran out of time was thrown away, although a waiting list for such cases exists.
- **Smallest change:** three of the four texts in the one question, and one condition that sends a timeout to the waiting list that is already there.
- **Left out on purpose:** the order check with both option orders, the threshold, the text for an unclear message, the instruction for the learning step, and the limits of the waiting list.

### Summary of the change

CORRECTION_CRITERIA gets new texts for correction, preference and neither. isCapacityThrow accepts the two timeout errors by their name, CodexExecJsonTimeoutError and TimeoutError, so the existing backlog takes the scrubbed capture.

### Decision-point inventory

One: what kind of message is this? By a model, as before, with both option orders and the same threshold. Two: may this error be tried again? By code, through the name of the error.

### 1. Over-block

Nothing is blocked. A question that only sounds like a complaint may be counted as one.

### 2. Under-block

A very hidden complaint can still be missed.

### 3. Level-of-abstraction fit

Simplest sound route: the question belongs to the listener, and the decision about a second attempt to the loop that owns the waiting list.

### Framework generality

the same on all frameworks. The two timeout names cover the Codex runner and the common adapter error.

### 4. Signal and authority

Signal only. The listener writes down an answer and has no power over a message or a session. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The listener asks a model, as before. Its answer is a signal and decides nothing.

### 5. Interactions

The waiting list is emptied by the same job as before, with the same limit on attempts and the same expiry.

### 6. External surfaces

The answers on GET /corrections/jev-shadow. No route, setting or stored field is added.

### 7. Multi-machine posture

Each machine listens to the messages it receives, as before. The waiting list stays local.

### 8. Rollback cost

Revert the commit and install. Nothing stored changes its form.

### Conclusion

More of what people mean as criticism is noticed, and a slow moment no longer loses it. The wording was measured on stored messages, with the bar fixed before the run.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing limit on attempts and the expiry of the waiting list. A case that keeps timing out ends there.

### Evidence pointers

tests/unit/jev-correction-shadow.test.ts and tests/unit/CorrectionCaptureBacklog-drain.test.ts. The wording was measured on stored messages, with the bar fixed before the run.

### Seen before

- **Searched:** the listener, the capture loop, its waiting list, the router that swaps to another provider, and the adapter that ends a slow command.
- **Found:** the waiting list already holds captures for a used-up quota, with a limit on attempts and an expiry. A timeout did not match its condition.
- **Differs:** nothing is added beside it. The timeout takes the same way as the other cases.

### Constitution check

One completed run, 113 standards, four possible points, all answered here. None changed the code.

- **Do the limit of attempts and the expiry throw away a correction that could still be learned?** They are the existing limits of the waiting list, and this change does not touch them. Before it, a timeout had no second attempt at all. The limits keep one message that always times out from using up attempts for the others. The message itself stays in the conversation history.
- **Is feedback lost when every attempt times out?** The attempt that ends the row is written to the audit log of the learning step, as for a used-up quota. This change makes the loss rarer. A lasting place for such cases would be a new part and is not claimed here.
- **Why does the waiting list stay on one machine?** It holds text from a private conversation, cleaned of secrets. It is kept where the message arrived, and the learning step runs there as well. Sending that text to other machines would spread it without need.
- **Why does the shared loop know a name from one runner?** The router hands back the original error on purpose, so that the cause is not hidden. The loop already sorts errors by name, and the common adapter name stands beside it. Changing what every runner throws would touch many more callers than this one.

### Second-pass review

**Reviewer:** Ladder Operations, independent of the author.

**Verdict:** PASS on the code.

The code of this change was read by a second reader: the texts of the question, and the condition that sends a timeout to the waiting list that is already there. The owner of the listener read the meaning of the question separately and agreed. A programming error is still dropped, and a test holds that.

Tier 1. Runtime file: src/core/JevCorrectionShadow.ts, src/monitoring/CorrectionCaptureLoop.ts. Test file: tests/unit/jev-correction-shadow.test.ts and tests/unit/CorrectionCaptureBacklog-drain.test.ts.

- **Harm removed.** The agent listens for messages that say something went wrong, so that it can learn from them. The listener asked its question too narrowly: a complaint in the form of a question often counted as an ordinary message, and a wish for one single task could count as a standing rule. Besides that, a learning step that ran out of time was thrown away, although a waiting list for such cases exists.
- **Smallest change.** Three of the four texts in the one question, and one condition that sends a timeout to the waiting list that is already there.
- **Left out on purpose.** The order check with both option orders, the threshold, the text for an unclear message, the instruction for the learning step, and the limits of the waiting list.
- **Over-block and under-block.** A longer question costs a few more words with each message that is checked.
- **Failure.** If the listener or the learning step fails, the message itself is still delivered and answered as before.
- **Does the server wait?** No. Both run beside the delivery of the message and never hold it.
- **Layer and authority.** Signal only. The listener writes down an answer and has no power over a message or a session. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine listens to the messages it receives, as before. The waiting list stays local.
- **External surfaces.** The answers on GET /corrections/jev-shadow. No route, setting or stored field is added.
- **Rollback.** Revert the commit and install. Nothing stored changes its form.
- LIVE: on where the listener is switched on (the development agent)

### Seen before

- **Searched:** the listener, the capture loop, its waiting list, the router that swaps to another provider, and the adapter that ends a slow command.
- **Found:** the waiting list already holds captures for a used-up quota, with a limit on attempts and an expiry. A timeout did not match its condition.
- **Differs:** nothing is added beside it. The timeout takes the same way as the other cases.

### Constitution check

One completed run, 113 standards, four possible points, all answered here. None changed the code.

- **Do the limit of attempts and the expiry throw away a correction that could still be learned?** They are the existing limits of the waiting list, and this change does not touch them. Before it, a timeout had no second attempt at all. The limits keep one message that always times out from using up attempts for the others. The message itself stays in the conversation history.
- **Is feedback lost when every attempt times out?** The attempt that ends the row is written to the audit log of the learning step, as for a used-up quota. This change makes the loss rarer. A lasting place for such cases would be a new part and is not claimed here.
- **Why does the waiting list stay on one machine?** It holds text from a private conversation, cleaned of secrets. It is kept where the message arrived, and the learning step runs there as well. Sending that text to other machines would spread it without need.
- **Why does the shared loop know a name from one runner?** The router hands back the original error on purpose, so that the cause is not hidden. The loop already sorts errors by name, and the common adapter name stands beside it. Changing what every runner throws would touch many more callers than this one.

### Framework generality

the same on all frameworks. The two timeout names cover the Codex runner and the common adapter error.

## Member: Approve a card on your phone, the PIN as backup

- **Harm:** the owner who presses Approve on a computer has to remember and type a PIN, although the phone beside the keyboard could decide the same card. An everyday card asks for the PIN again whenever the sign-in of the page has run out. Two gaps stood behind it: the phone could approve a card that spends money without naming a sum, and a card that was already decided took a second yes. Seen on the shipped code on 27 December 2026.
- **Smallest change:** the decision is the one the phone could already make. New are one notice that opens exactly this card, and a sheet that waits and reads the card.
- **Left out on purpose:** the page gets no proof and no lasting right from the phone. Cards only the phone may decide from the start keep their line of words. The way without a notice inside the app is a change of the app. A phone that is paired on another machine of the agent is not offered here.

### Summary of the change

workBoardRoutes.ts says with its refusal whether a phone can take this tap, and takes the request for a notice. MobilePush.ts sends it to the phones that may decide. owner-send.js asks the sheet first and the PIN second. everydayCards.ts holds the one rule for what a card must name, used for the offer, the notice and the approval. WorkBoardService.ts refuses a yes on a decided card. work.js shows the sheet and reads the card; work-model.js tells from two readings what became of it.

### Decision-point inventory

Whether the phone is offered: by the state of the card, the tap, and a phone that can decide and be notified. Whether the card is decided: by the phone's own tap alone.

### 1. Over-block

Somebody who asks for more than ten cards in an hour gets no further notice, although every request was meant. The cards still wait in the app and the PIN works. Cards made before this change that spend money and do not name the three details can no longer be approved on the phone; they take the PIN until the agent adds the lines.

### 2. Under-block

Any caller with the key of the agent can cause a notice for a card that really waits. It carries fixed words, gives no right and is limited.

### 3. Level-of-abstraction fit

Simplest sound route: at the one place where the page asks for the PIN, so every way to it is covered.

### Framework generality

A card that spends money or sends something outside asked on the dashboard for the PIN alone. The phone could already decide the same card with Face ID or its passcode, but nothing led there.

### 4. Signal and authority

None is added. The notice opens a card, and the existing check of the phone's signature decides. Two refusals are new: a yes on a decided card, and a phone's yes to spending without its details. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

After a notice of its own, ordinary notices to the same phone wait their two minutes as after any other.

### 6. External surfaces

The step after Continue on a card of the Work page; one request, POST /work-board/cards/:id/ask-phone; one notice on the phone.

### 6b. Operator-surface quality

The sheet has one task: decide this card. What the card asks stands above the buttons, then “Approve on your phone” as the one strong button and “Use your PIN instead” as the quiet one. Agent proposes, operator approves: the agent wrote the card, and only the owner's phone or PIN decides it. The message and both buttons stay in sight while a long card scrolls.

### 6c. Delight the user

One press, one look at the phone, done. The pictures come from a real browser with an invented card.

1. Clear visual hierarchy: what is asked, then the two ways.
2. One obvious next action: the phone.
3. Calm spacing and type: while waiting there is one sentence and one hint.
4. No internal ids or raw formatting: plain sentences.
5. In a narrow window the buttons stay whole and nothing runs out of the page.

Instead of the PIN alone, the phone first, narrow

- Before: upgrades/side-effects/shots/card-on-phone/old-sheet-390.png

![Before: Instead of the PIN alone, the phone first, narrow](shots/card-on-phone/old-sheet-390.png)

- After: upgrades/side-effects/shots/card-on-phone/new-sheet-390.png

![After: Instead of the PIN alone, the phone first, narrow](shots/card-on-phone/new-sheet-390.png)

While the phone decides, narrow

- Before: upgrades/side-effects/shots/card-on-phone/old-sheet-390.png

![Before: While the phone decides, narrow](shots/card-on-phone/old-sheet-390.png)

- After: upgrades/side-effects/shots/card-on-phone/new-waiting-390.png

![After: While the phone decides, narrow](shots/card-on-phone/new-waiting-390.png)

Decided on the phone, narrow

- Before: upgrades/side-effects/shots/card-on-phone/old-sheet-390.png

![Before: Decided on the phone, narrow](shots/card-on-phone/old-sheet-390.png)

- After: upgrades/side-effects/shots/card-on-phone/new-decided-390.png

![After: Decided on the phone, narrow](shots/card-on-phone/new-decided-390.png)

The card changed meanwhile, narrow

- Before: upgrades/side-effects/shots/card-on-phone/old-sheet-390.png

![Before: The card changed meanwhile, narrow](shots/card-on-phone/old-sheet-390.png)

- After: upgrades/side-effects/shots/card-on-phone/new-changed-390.png

![After: The card changed meanwhile, narrow](shots/card-on-phone/new-changed-390.png)

Instead of the PIN alone, the phone first, wide

- Before: upgrades/side-effects/shots/card-on-phone/old-sheet-1280.png

![Before: Instead of the PIN alone, the phone first, wide](shots/card-on-phone/old-sheet-1280.png)

- After: upgrades/side-effects/shots/card-on-phone/new-sheet-1280.png

![After: Instead of the PIN alone, the phone first, wide](shots/card-on-phone/new-sheet-1280.png)

While the phone decides, wide

- Before: upgrades/side-effects/shots/card-on-phone/old-sheet-1280.png

![Before: While the phone decides, wide](shots/card-on-phone/old-sheet-1280.png)

- After: upgrades/side-effects/shots/card-on-phone/new-waiting-1280.png

![After: While the phone decides, wide](shots/card-on-phone/new-waiting-1280.png)

Decided on the phone, wide

- Before: upgrades/side-effects/shots/card-on-phone/old-sheet-1280.png

![Before: Decided on the phone, wide](shots/card-on-phone/old-sheet-1280.png)

- After: upgrades/side-effects/shots/card-on-phone/new-decided-1280.png

![After: Decided on the phone, wide](shots/card-on-phone/new-decided-1280.png)

The card changed meanwhile, wide

- Before: upgrades/side-effects/shots/card-on-phone/old-sheet-1280.png

![Before: The card changed meanwhile, wide](shots/card-on-phone/old-sheet-1280.png)

- After: upgrades/side-effects/shots/card-on-phone/new-changed-1280.png

![After: The card changed meanwhile, wide](shots/card-on-phone/new-changed-1280.png)

### 7. Multi-machine posture

Each machine counts its own notices and reaches the phones paired with it. The card itself is the same on every machine.

### 8. Rollback cost

Reverting the commit brings the PIN alone back. The older code ignores the few times left in the file of the notices.

### Conclusion

The owner decides such a card on the phone and types the PIN only by choice. To be looked at after the installation, on a test agent with a simulated phone and an invented card: that one press leads to one notice, that the notice opens this card, that one confirmation decides it, and that the page says so.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The times of the last notices stand in the small file the notices already use, so a restart keeps the count. The app can later open the card without a notice; that is its own change.

### Evidence pointers

tests/e2e/phone-work-cards-alive.test.ts, tests/integration/work-board-routes.test.ts, tests/unit/console-work-ask-kind.test.ts, tests/unit/everyday-cards.test.ts, tests/unit/mobile-push-notify-info.test.ts. To be looked at after the installation, on a test agent with a simulated phone and an invented card: that one press leads to one notice, that the notice opens this card, that one confirmation decides it, and that the page says so.

### Seen before

- **The phone decides, the page reads.** The notice opens the card in the app. The app reads the card anew, shows what is asked, and Face ID or the phone's passcode signs exactly this card with exactly this content. The page only reads what became of it.
- **Nothing old counts.** If the card changed, the phone's signature is refused as before, and the page says that the card changed. It never shows a changed or otherwise settled card as decided.
- **One notice of its own.** It is not folded together with other notices, because “2 more things need you” would name no card. It says fixed words and no word of the card.
- **Spending says what it spends.** A card that spends or goes outside is offered to the phone only when its own text names the action, a definite sum with its currency, and the recipient, each on one line. The approval already covers this text and the app already shows it, so no field is new. Without the lines the PIN stays, and the server refuses a phone's yes to spending, also from a sheet that was open before.
- **Decided is decided.** A second yes on the same card is refused, even if its proof was given out before the first one.
- **Few notices.** Once per card and minute and ten in an hour, for all callers together, also across a restart. A notice that did not arrive says so and may be asked for again.
- **The PIN stays** wherever it was allowed. Without a phone that can decide and be notified, everything looks as before.

### Constitution check

The check was completed in one run on this record on 27 December 2026, against 113 standards. It named five points; each is answered here.

- **Judgment Within Floors, the limits.** Once per card and minute and ten in an hour were set as a condition by the reader of the sign-in rules, because any session of the agent could ask. They are a ceiling against a flood, not a judgment about a card. A notice that did not arrive may be asked for again at once. After the tenth the card still waits in the app, and the PIN works.
- **Judgment Within Floors, the two minutes.** They are the rule the app already has after every notice, and this change leaves it as it is. A notice that comes in that time is not lost: it arrives folded with the others when the two minutes are over.
- **Bounded Notification Surface.** This notice exists only because the owner pressed a button for one card, and it names nothing by itself. The count is kept per machine in the small file the notices already use, so a restart does not start it anew, and nobody is notified without a press or a request for a card that truly waits.
- **Always a Multi-Machine Entity.** The card is the same on every machine, and a decision made anywhere shows on all of them. Only the notice comes from the machine whose page is open. If the phone is paired elsewhere, the button does not appear, and the PIN and the list in the app work as before. The record says so.
- **The Owner Needs Only a Phone and a Face or Fingerprint.** What is shown so far is shown with an invented phone and its signature, and the record says so. The check of the signature itself is the one that is in use today and is not changed. The look with a simulated phone after the installation is named under what is measured.

### Second-pass review

**Reviewer:** echo-ladder-operations and echo-identity-and-security-levels, not the author
**Verdict:** CODE PASS on 27 December 2026 by both, read on 4bf5625f916f6e4cf140fb10ee07e763623a4f65 (the difference to 2a03aafef8071430c9176addd49b8cd14df65cd6, read whole before). One reader ran the check of the three lines with a second and contradicting sum, an empty second line, a second recipient and a line written in another way; all were refused, and one definite sum passed. The check of a decided card, of the limit after a restart and of the receipt for a changed card and a replaced question passed too. No real phone and no real notice was used.

- **Form and words (echo-one-decision-card):** yes for the same head; the sheet, the waiting state and the changed card were opened at phone width.
- **Pictures reviewed (echo-instar-dashboard-makeover):** upgrades/side-effects/shots/card-on-phone/new-changed-1280.png, upgrades/side-effects/shots/card-on-phone/new-changed-390.png, upgrades/side-effects/shots/card-on-phone/new-decided-1280.png, upgrades/side-effects/shots/card-on-phone/new-decided-390.png, upgrades/side-effects/shots/card-on-phone/new-sheet-1280.png, upgrades/side-effects/shots/card-on-phone/new-sheet-390.png, upgrades/side-effects/shots/card-on-phone/new-waiting-1280.png, upgrades/side-effects/shots/card-on-phone/new-waiting-390.png, upgrades/side-effects/shots/card-on-phone/old-sheet-1280.png, upgrades/side-effects/shots/card-on-phone/old-sheet-390.png; opened by the reviewer, echo-instar-dashboard-makeover, not the author
- **Noted by a reader, not changed:** if the lookup “is this the version card of a project app” fails, a second yes with Face ID on an approved card is written once more instead of refused. It decides nothing new.

Tier 1. Runtime file: dashboard/console/owner-send.js, dashboard/console/work-model.js, dashboard/console/work.js, src/core/MobilePush.ts, src/core/WorkBoardService.ts, src/core/workBoardViews.ts, src/data/awareness/phone-work-cards.md, src/data/awareness/work-board-cards-instead-of-asking.md, src/server/CapabilityIndex.ts, src/server/everydayCards.ts, src/server/routes.ts, src/server/workBoardRoutes.ts. Test file: tests/e2e/phone-work-cards-alive.test.ts, tests/integration/work-board-routes.test.ts, tests/unit/console-work-ask-kind.test.ts, tests/unit/everyday-cards.test.ts, tests/unit/mobile-push-notify-info.test.ts.

- **Harm removed.** The owner who presses Approve on a computer has to remember and type a PIN, although the phone beside the keyboard could decide the same card. An everyday card asks for the PIN again whenever the sign-in of the page has run out. Two gaps stood behind it: the phone could approve a card that spends money without naming a sum, and a card that was already decided took a second yes. Seen on the shipped code on 27 December 2026.
- **Smallest change.** The decision is the one the phone could already make. New are one notice that opens exactly this card, and a sheet that waits and reads the card.
- **Left out on purpose.** The page gets no proof and no lasting right from the phone. Cards only the phone may decide from the start keep their line of words. The way without a notice inside the app is a change of the app. A phone that is paired on another machine of the agent is not offered here.
- **Over-block and under-block.** Over-block and under-block: when the phone is offered.
- **Failure.** If the notice cannot be sent, the sheet says so and the PIN stays. If the page cannot read the card for a moment, it reads again. After ten minutes it says that no answer came.
- **Does the server wait?** The page waits at most ten minutes while its sheet is open. Closing it changes nothing on the card.
- **Layer and authority.** None is added. The notice opens a card, and the existing check of the phone's signature decides. Two refusals are new: a yes on a decided card, and a phone's yes to spending without its details. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine counts its own notices and reaches the phones paired with it. The card itself is the same on every machine.
- **External surfaces.** The step after Continue on a card of the Work page; one request, POST /work-board/cards/:id/ask-phone; one notice on the phone.
- **Rollback.** Reverting the commit brings the PIN alone back. The older code ignores the few times left in the file of the notices.
- LIVE: on with the installation

### Seen before

- **The phone decides, the page reads.** The notice opens the card in the app. The app reads the card anew, shows what is asked, and Face ID or the phone's passcode signs exactly this card with exactly this content. The page only reads what became of it.
- **Nothing old counts.** If the card changed, the phone's signature is refused as before, and the page says that the card changed. It never shows a changed or otherwise settled card as decided.
- **One notice of its own.** It is not folded together with other notices, because “2 more things need you” would name no card. It says fixed words and no word of the card.
- **Spending says what it spends.** A card that spends or goes outside is offered to the phone only when its own text names the action, a definite sum with its currency, and the recipient, each on one line. The approval already covers this text and the app already shows it, so no field is new. Without the lines the PIN stays, and the server refuses a phone's yes to spending, also from a sheet that was open before.
- **Decided is decided.** A second yes on the same card is refused, even if its proof was given out before the first one.
- **Few notices.** Once per card and minute and ten in an hour, for all callers together, also across a restart. A notice that did not arrive says so and may be asked for again.
- **The PIN stays** wherever it was allowed. Without a phone that can decide and be notified, everything looks as before.

### Constitution check

The check was completed in one run on this record on 27 December 2026, against 113 standards. It named five points; each is answered here.

- **Judgment Within Floors, the limits.** Once per card and minute and ten in an hour were set as a condition by the reader of the sign-in rules, because any session of the agent could ask. They are a ceiling against a flood, not a judgment about a card. A notice that did not arrive may be asked for again at once. After the tenth the card still waits in the app, and the PIN works.
- **Judgment Within Floors, the two minutes.** They are the rule the app already has after every notice, and this change leaves it as it is. A notice that comes in that time is not lost: it arrives folded with the others when the two minutes are over.
- **Bounded Notification Surface.** This notice exists only because the owner pressed a button for one card, and it names nothing by itself. The count is kept per machine in the small file the notices already use, so a restart does not start it anew, and nobody is notified without a press or a request for a card that truly waits.
- **Always a Multi-Machine Entity.** The card is the same on every machine, and a decision made anywhere shows on all of them. Only the notice comes from the machine whose page is open. If the phone is paired elsewhere, the button does not appear, and the PIN and the list in the app work as before. The record says so.
- **The Owner Needs Only a Phone and a Face or Fingerprint.** What is shown so far is shown with an invented phone and its signature, and the record says so. The check of the signature itself is the one that is in use today and is not changed. The look with a simulated phone after the installation is named under what is measured.

### Framework generality

A card that spends money or sends something outside asked on the dashboard for the PIN alone. The phone could already decide the same card with Face ID or its passcode, but nothing led there.

## Member: The weekly level of a Claude account can also be read with its own long-lived token

- **Harm:** An agent with several Claude accounts picks the one with room. For that it reads the weekly level of each account from the usage page, with the stored sign-in of that account. Such a sign-in ends after a while, and a person has to sign in again. Claude Code also knows a long-lived token for each account, but the usage page refuses it. So an account that has only such a token has no level, and the agent cannot choose it well.
- **Smallest change:** For an account that is named in the setup, the poller makes one very small call with the account's own token and reads the level from the message that Claude Code prints beside each answer. The level is written into the log beside the one of the stored sign-in. It is kept only when the stored sign-in gave none.
- **Left out on purpose:** Sessions still start with the stored sign-in. Nothing is signed in, ended or switched because of this reading. An account without an entry in the setup is read as before.

### Summary of the change

The poller reads the weekly level of a named Claude account also with the account's own long-lived token, beside the stored sign-in, and keeps it only when the sign-in gave none.

### Decision-point inventory

Which token may an account use? Only one that is written down for it in this machine's setup, once, under the name that belongs to this account.

### 1. Over-block

None. A wrong entry only means that no second reading is made.

### 2. Under-block

How the message looks for an account that has used up its week was not measured, because none had. The known text for a used-up week is read as full; a used-up session or model limit gives no level. A level can be up to 15 minutes old, like every other one.

### 3. Level-of-abstraction fit

Simplest sound route: The reading belongs to the poller that reads all levels. The call is the one that tests a stored sign-in today, under the same limit for such calls on a machine.

### Framework generality

Claude accounts only. For Codex and the others nothing changes, because the token and the message belong to Claude Code.

### 4. Signal and authority

No authority changes. The token is taken from the encrypted vault by its exact name and is only in the environment of the one small call, which runs with a login folder of its own that nobody signs in to, never in an argument, a file or the log. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made by a model. For each named account one very small call to Claude Code is added in each round of the poller, every 15 minutes; its use is counted like every other call, under a name of its own.

### 5. Interactions

A reading with the token never changes whether an account counts as signed in, and never opens a sign-in page.

### 6. External surfaces

None is changed. The reading stands in the log.

### 7. Multi-machine posture

The entry stands in the setup of one machine and is not sent to others. A machine without the entry, or without the token in its vault, reads as before. The level that is kept travels like every other level, under a name that older versions know.

### 8. Rollback cost

Take the entry out of the setup, or revert the change. Nothing stored changes its form.

### Conclusion

The level of a named Claude account no longer depends on the stored sign-in alone. For one day both levels of each named account are compared in the log, reading by reading. They must agree to one point, apart from what was used between the two calls. Only after that may sessions start with the token.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. At most one call for each named account in a round, none beside a running one; each ends by itself or is ended after 30 seconds. A refusal is asked once more, then not again. Without an answer nothing is tried again before the next round.

### Evidence pointers

tests/unit/account-setup-token.test.ts, tests/e2e/stale-process-login-expired-alive.test.ts. For one day both levels of each named account are compared in the log, reading by reading. They must agree to one point, apart from what was used between the two calls. Only after that may sessions start with the token.

### Seen before

- **Searched:** every reader of an account's level, the small call that tests a stored sign-in, the places where a sign-in token enters a process, the vault, and the tests of all of these.
- **Found:** the small call exists already. It is used here with another environment, and its start is now one function for both.
- **Not found:** a reader of the level message. Its two real forms were recorded from Claude Code 2.1.358; they differ for a small model and for Fable. The test holds both, with invented levels.
- **Left as it is on purpose:** the stored sign-in alone decides whether an account can be used. A good token beside a dead sign-in must not call the account usable while sessions start with the sign-in.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named six points; all are answered here.

- **Maturation path.** This change only reads. Its one effect is a level for an account that had none, marked with the way it was read. The step with consequences, sessions that start with the token, is a change of its own and waits for the comparison.
- **Judgment within floors (one day, one point).** Right that these are no proof of reliability. They end nothing by themselves: a person looks at both readings, and a difference is explained, not refused.
- **Judgment within floors (30 seconds).** The limit is the one that the test of a stored sign-in has today. A late answer is lost, not wrong; the next round asks again.
- **Capacity safety.** The record was too short here and is corrected: at most one call for each named account in a round, under the common limit for such calls on a machine, and a token that is refused twice is left alone.
- **Token audit.** Right, corrected: the record said that no model call is added. One very small call for each named account in a round is added, and its use is counted under a name of its own.
- **Real examples for a reader.** The two message forms of an account with room were recorded from the real program. The text for a used-up week is the one that the agent already reads elsewhere. The paper names what was not measured. If the text differs, no level is written.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole difference and the message forms of Claude Code on 27 December 2026.

**Verdict:** CODE PASS on 27 December 2026 on head 1eb18429809f4aa988ef5e370b384fc07a1508f4

1. In the first form a used-up session limit was read as a full week. Repaired: only the known text for a used-up week counts as full, every other limit gives no level.
2. In the first form the small call stood before the stored level was saved. Repaired: it runs in the background, after every stored level is saved.
3. Identity and Security Levels passed the way of the token on 27 December 2026: one approved pair of account and name, out of the encrypted vault, only into the environment of the one small call.

Tier 1. Runtime file: src/core/accountSetupToken.ts, src/core/QuotaPoller.ts, src/core/freshLoginProbe.ts, src/core/types.ts, src/commands/server.ts. Test file: tests/unit/account-setup-token.test.ts, tests/e2e/stale-process-login-expired-alive.test.ts.

- **Harm removed.** An agent with several Claude accounts picks the one with room. For that it reads the weekly level of each account from the usage page, with the stored sign-in of that account. Such a sign-in ends after a while, and a person has to sign in again. Claude Code also knows a long-lived token for each account, but the usage page refuses it. So an account that has only such a token has no level, and the agent cannot choose it well.
- **Smallest change.** For an account that is named in the setup, the poller makes one very small call with the account's own token and reads the level from the message that Claude Code prints beside each answer. The level is written into the log beside the one of the stored sign-in. It is kept only when the stored sign-in gave none.
- **Left out on purpose.** Sessions still start with the stored sign-in. Nothing is signed in, ended or switched because of this reading. An account without an entry in the setup is read as before.
- **Over-block and under-block.** Nothing is refused.
- **Failure.** No message, no answer or no free place for the call: no level is written, the log says why, and the level of the stored sign-in counts as before. A token that is refused twice in a row is not asked again until the vault holds another one or the agent restarts.
- **Does the server wait?** No. The calls run one after another in the background once every stored level is saved; each is ended after 30 seconds.
- **Layer and authority.** No authority changes. The token is taken from the encrypted vault by its exact name and is only in the environment of the one small call, which runs with a login folder of its own that nobody signs in to, never in an argument, a file or the log. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The entry stands in the setup of one machine and is not sent to others. A machine without the entry, or without the token in its vault, reads as before. The level that is kept travels like every other level, under a name that older versions know.
- **External surfaces.** None is changed. The reading stands in the log.
- **Rollback.** Take the entry out of the setup, or revert the change. Nothing stored changes its form.
- LIVE: on with the installation

### Seen before

- **Searched:** every reader of an account's level, the small call that tests a stored sign-in, the places where a sign-in token enters a process, the vault, and the tests of all of these.
- **Found:** the small call exists already. It is used here with another environment, and its start is now one function for both.
- **Not found:** a reader of the level message. Its two real forms were recorded from Claude Code 2.1.358; they differ for a small model and for Fable. The test holds both, with invented levels.
- **Left as it is on purpose:** the stored sign-in alone decides whether an account can be used. A good token beside a dead sign-in must not call the account usable while sessions start with the sign-in.

### Constitution check

The check was run on this record on 27 December 2026, against 113 standards. The run named six points; all are answered here.

- **Maturation path.** This change only reads. Its one effect is a level for an account that had none, marked with the way it was read. The step with consequences, sessions that start with the token, is a change of its own and waits for the comparison.
- **Judgment within floors (one day, one point).** Right that these are no proof of reliability. They end nothing by themselves: a person looks at both readings, and a difference is explained, not refused.
- **Judgment within floors (30 seconds).** The limit is the one that the test of a stored sign-in has today. A late answer is lost, not wrong; the next round asks again.
- **Capacity safety.** The record was too short here and is corrected: at most one call for each named account in a round, under the common limit for such calls on a machine, and a token that is refused twice is left alone.
- **Token audit.** Right, corrected: the record said that no model call is added. One very small call for each named account in a round is added, and its use is counted under a name of its own.
- **Real examples for a reader.** The two message forms of an account with room were recorded from the real program. The text for a used-up week is the one that the agent already reads elsewhere. The paper names what was not measured. If the text differs, no level is written.

### Framework generality

Claude accounts only. For Codex and the others nothing changes, because the token and the message belong to Claude Code.

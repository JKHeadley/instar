- **Harm:** On a card that waits for a yes, the way to say no was called Not important and demanded a reason. A Telegram message about such a card offered only Approve and Hold.
- **Smallest change:** The same close as before under the word Decline, its reason optional, and a third button for it under the Telegram message. A card that is already closed refuses a second close, so the first reason stays. A card declined without a reason says just that, and no words are put in quotation marks that the person did not write.
- **Left out on purpose:** No new record, store, route or setting. Other cards keep Not important with a required reason. A written answer is an ordinary message and never declines anything. The one button for several tasks is unchanged.

# Side-Effects Review — Group: decline a card that waits for a yes

**Version / slug:** `group-decline-waiting-card`

**Change class:** correction — corrects: observed: on a card waiting for approval the only way to say no was called Not important and required a reason, and a Telegram message about it offered no way to say no — surface: the buttons of a waiting card on the Work page and under its Telegram message

## Summary of the change

A waiting card offers Decline on the Work page and under its Telegram message. Both end in the existing close as not important. The board fills in the words "No reason given." when a waiting card is closed without one.

## Composition

The single member is upgrades/side-effects/decline-waiting-card.md, with its plain record upgrades/side-effects/decline-waiting-card.eli16.md and its release fragment upgrades/next/decline-waiting-card.md.

## Decision-point inventory

None by a model.

## 1. Over-block

A phone cannot know before Face ID whether a card still waits. A close without a reason on a card that no longer waits is refused after Face ID, not before. A second close of any kind on a closed card is refused with the words that the card is decided already. To change it, reopen the card first.

## 2. Under-block

A decline without a reason tells the agent that the card was not wanted, not why. It stands in the list the agent reads with the title of the card and the words "No reason given." The guide of the agent says to infer no preference from them. A card declined with a reason still says "Closed as not important" with that reason, because the record does not say which of the two buttons was used. A person who types exactly "No reason given." makes the same note as an empty reason, so the page treats both alike. The stored record stays as it is.

## 3. Level-of-abstraction fit

Simplest sound route: the board, which already judges a close, decides whether a reason is needed. The page and Telegram only offer the button.

## Framework generality

The cards and buttons do not depend on the framework that runs the agent.

## 4. Signal and authority

The Work Board stays the one place that decides. The Telegram button ends in the same owner action as before, with the same checks of person, chat, card and message. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

None. The code compares the status of the card and fixed button codes. No text is judged.

## 5. Interactions

If the card changed or was decided since the message was sent, the button changes nothing and says so. Approve and Hold are unchanged. Reopen works on a declined card as on any closed card, and after it the card can be closed again.

## 6. External surfaces

The Work page, the message in Telegram that links one waiting card, and the phone route, which accepts Not important without a reason. No new route, field or stored value.

## 6b. Operator-surface quality

The card has Approve and Decline side by side. The reason may stay empty, and the page says so. Looked at in pictures with invented data at 1280x728 and 390x844.

## 6c. Delight the user

1. Clear visual hierarchy. The card and its question stay first. The buttons stand under them.
2. One obvious next action. Approve stays the main button and Decline is quieter beside it.
3. Calm spacing and type. The buttons use the existing styles, and the reason field opens only after the tap on Decline.
4. No internal ids or raw formatting. The new words contain none.
5. Polish matched across surfaces. Telegram and the page use the same word for the same act. The phone app is held by its own builders.

The pictures come from a real browser with invented content, dark theme. The Telegram ones are drawings with the real words of the change, not pictures of Telegram.

The waiting card.

Phone, 390 wide:

- Before: upgrades/side-effects/shots/decline-waiting-card/before-card-390.png
- After: upgrades/side-effects/shots/decline-waiting-card/after-card-390.png

Computer, 1280 wide:

- Before: upgrades/side-effects/shots/decline-waiting-card/before-card-1280.png
- After: upgrades/side-effects/shots/decline-waiting-card/after-card-1280.png

After the tap on the button.

Phone, 390 wide:

- Before: upgrades/side-effects/shots/decline-waiting-card/before-reason-390.png
- After: upgrades/side-effects/shots/decline-waiting-card/after-reason-390.png

Computer, 1280 wide:

- Before: upgrades/side-effects/shots/decline-waiting-card/before-reason-1280.png
- After: upgrades/side-effects/shots/decline-waiting-card/after-reason-1280.png

The step before the PIN, with a reason.

Phone, 390 wide:

- Before: upgrades/side-effects/shots/decline-waiting-card/before-confirm-390.png
- After: upgrades/side-effects/shots/decline-waiting-card/after-confirm-with-reason-390.png

Computer, 1280 wide:

- Before: upgrades/side-effects/shots/decline-waiting-card/before-confirm-1280.png
- After: upgrades/side-effects/shots/decline-waiting-card/after-confirm-with-reason-1280.png

The closed card. Before, a reason was required, so that picture has one. After, it was declined without a reason.

Phone, 390 wide:

- Before: upgrades/side-effects/shots/decline-waiting-card/before-closed-390.png
- After: upgrades/side-effects/shots/decline-waiting-card/after-closed-390.png

Computer, 1280 wide:

- Before: upgrades/side-effects/shots/decline-waiting-card/before-closed-1280.png
- After: upgrades/side-effects/shots/decline-waiting-card/after-closed-1280.png

The step that reopens it, in the same two states.

Phone, 390 wide:

- Before: upgrades/side-effects/shots/decline-waiting-card/before-reopen-390.png
- After: upgrades/side-effects/shots/decline-waiting-card/after-reopen-390.png

Computer, 1280 wide:

- Before: upgrades/side-effects/shots/decline-waiting-card/before-reopen-1280.png
- After: upgrades/side-effects/shots/decline-waiting-card/after-reopen-1280.png

The message in Telegram, drawn.

Phone, 390 wide:

- Before: upgrades/side-effects/shots/decline-waiting-card/before-telegram-390.png
- After: upgrades/side-effects/shots/decline-waiting-card/after-telegram-390.png

Computer, 1280 wide:

- Before: upgrades/side-effects/shots/decline-waiting-card/before-telegram-1280.png
- After: upgrades/side-effects/shots/decline-waiting-card/after-telegram-1280.png

## 7. Multi-machine posture

The record keeps its two fields, so a machine without this change can read a decline. A message sent before the change keeps its two buttons and they still work. A machine without the change does not know the new button and changes nothing. Two machines that each record a close before they hear of each other can still leave two closes, as before.

## 8. Rollback cost

Revert the commit. No data changes. LIVE: on with the installation. Then look at the next message about a waiting card and check that it has three buttons.

## Conclusion

A person can say no to a waiting card in the same words on both surfaces: with one tap in Telegram, and on the Work page with the same steps as every other close there. The cases cover a decline without a reason and with one, a second tap, a card declined in Telegram and then closed on the phone and the reverse, a written answer before and after the tap, a card approved elsewhere, a person without the right, an unproven tap, an older message with two buttons, and a card that no longer waits. A page case follows the taps up to the PIN. Two cases check the words on a declined card, on the board and in the conversation, without a reason and with one. A server case closes and reopens the card through the real routes. The paired cases show two decisions one after the other on one board. They do not show two machines writing at the same moment while disconnected. Nothing here was measured on a running system.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or start is added.

## Evidence pointers

tests/e2e/work-card-closeout-alive.test.ts, tests/integration/work-card-closeout-routes.test.ts, tests/integration/work-card-named-tasks-routes.test.ts, tests/integration/work-card-telegram-tap-routes.test.ts, tests/unit/console-work-ask-kind.test.ts, tests/unit/console-work-brief.test.ts, tests/unit/console-work-closeout.test.ts, tests/unit/work-card-closeout.test.ts, tests/unit/work-card-telegram-tap.test.ts. The cases cover a decline without a reason and with one, a second tap, a card declined in Telegram and then closed on the phone and the reverse, a written answer before and after the tap, a card approved elsewhere, a person without the right, an unproven tap, an older message with two buttons, and a card that no longer waits. A page case follows the taps up to the PIN. Two cases check the words on a declined card, on the board and in the conversation, without a reason and with one. A server case closes and reopens the card through the real routes. The paired cases show two decisions one after the other on one board. They do not show two machines writing at the same moment while disconnected. Nothing here was measured on a running system.

## Seen before

- **Searched:** our records, the changes and the code for the close buttons on a work card and the buttons under a Telegram message.
- **Found:** a change (#3511) keeps a Not important reason with the title that was closed. A change (#5387) let everyday cards be approved without a second PIN. The two Telegram buttons exist since December.
- **Differs:** neither gave a waiting card a plain no. This change reuses the existing close and the existing Telegram tap.

## Constitution check

One run on 2026-12-28 on the text and the change, four points. The code stays as it is. One sentence of the conclusion was made more exact after the run, because of the third and fourth point.

- **Two machines that are disconnected can each record a close.** True, and named under Multi-machine posture. It was so before this change. The change refuses a second close wherever the first one is already known. Settling two closes made while disconnected belongs to the shared record of the board, which this change does not touch.
- **A person who types exactly "No reason given." looks like one who typed nothing.** True, and named under Under-block. Telling them apart needs a new field that every machine has to know. The effect is small: the card says that no reason was given, and the words the person typed say the same.
- **Nothing was measured on a running system, and the Telegram pictures are drawings.** True. The conclusion now says what each surface does and no more. After the installation, a look at a real message about a waiting card and at the card on the Work page is owed. The change is not called proven before that.
- **The Work page asks for a PIN.** True, and not new: every close on that page asks for it, and this change does not alter it. In Telegram the tap is enough, and on the phone route Face ID is.

## Second-pass review

**Reviewer:** a second reader who did not write the change

**Concur: PASS.** The final code and its cases were read on 28 December 2026, after one round of changes: a second close must not replace the first, and one case has to send a real written answer.

The last difference, five files with the words for a decline without a reason, was read by the same reader on 28 December 2026: no objection.

**Pictures reviewed by a separate reader who did not write the change, each one opened on 28 December 2026:** before-card-390.png, before-card-1280.png, after-card-390.png, after-card-1280.png, before-reason-390.png, before-reason-1280.png, after-reason-390.png, after-reason-1280.png, before-confirm-390.png, before-confirm-1280.png, after-confirm-with-reason-390.png, after-confirm-with-reason-1280.png, after-confirm-390.png, after-confirm-1280.png, before-closed-390.png, before-closed-1280.png, after-closed-390.png, after-closed-1280.png, before-reopen-390.png, before-reopen-1280.png, after-reopen-390.png, after-reopen-1280.png, before-telegram-390.png, before-telegram-1280.png, after-telegram-390.png, after-telegram-1280.png. Concur: PASS.

- Approve stays the main button, Decline is whole at both widths, and the step before the PIN says what happens. The words match on the page and in the Telegram drawing. A card declined without a reason says so, and Reopen stays its one main button.
- Weak points that do not block: a card declined with a reason still says "Closed as not important". A written answer in Telegram does not change the card. The answer after the Telegram tap is long enough to open as a small window. The sentence the board stores for a missing reason stands in two files.
- Not in the pictures: a card declined with a reason after it is closed, the PIN and the real look in Telegram.

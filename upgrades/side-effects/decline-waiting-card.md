# Decline a card that waits for a yes: side effects

**Change class:** correction — corrects: observed: on a card waiting for approval the only way to say no was called Not important and required a reason, and a Telegram message about it offered no way to say no — surface: the buttons of a waiting card on the Work page and under its Telegram message

Tier 1. Runtime files: dashboard/console/work-model.js, src/core/WorkBoardService.ts, src/core/workBoardViews.ts, src/server/mobilePermissionsRoutes.ts, src/server/workCardTelegramTap.ts, src/data/awareness/work-card-closeout.md. Test files: tests/e2e/work-card-closeout-alive.test.ts, tests/integration/work-card-closeout-routes.test.ts, tests/integration/work-card-named-tasks-routes.test.ts, tests/integration/work-card-telegram-tap-routes.test.ts, tests/unit/console-work-ask-kind.test.ts, tests/unit/console-work-brief.test.ts, tests/unit/console-work-closeout.test.ts, tests/unit/work-card-closeout.test.ts, tests/unit/work-card-telegram-tap.test.ts.

- **Harm removed.** On a card that waits for a yes, the way to say no was called Not important and demanded a reason. A Telegram message about such a card offered only Approve and Hold.
- **Smallest change.** The same close as before under the word Decline, its reason optional, and a third button for it under the Telegram message. A card that is already closed refuses a second close, so the first reason stays. A card declined without a reason says just that, and no words are put in quotation marks that the person did not write.
- **Left out on purpose.** No new record, store, route or setting. Other cards keep Not important with a required reason. A written answer is an ordinary message and never declines anything. The one button for several tasks is unchanged.
- **Over-block.** A phone cannot know before Face ID whether a card still waits. A close without a reason on a card that no longer waits is refused after Face ID, not before. A second close of any kind on a closed card is refused with the words that the card is decided already. To change it, reopen the card first.
- **Under-block.** A decline without a reason tells the agent that the card was not wanted, not why. It stands in the list the agent reads with the title of the card and the words "No reason given." The guide of the agent says to infer no preference from them. A card declined with a reason still says "Closed as not important" with that reason, because the record does not say which of the two buttons was used. A person who types exactly "No reason given." makes the same note as an empty reason, so the page treats both alike. The stored record stays as it is.
- **Failure.** If the card changed or was decided since the message was sent, the button changes nothing and says so.
- **Does the server wait?** No. There is no new request or timer.
- **Layer and authority.** The Work Board stays the one place that decides. The Telegram button ends in the same owner action as before, with the same checks of person, chat, card and message. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The record keeps its two fields, so a machine without this change can read a decline. A message sent before the change keeps its two buttons and they still work. A machine without the change does not know the new button and changes nothing. Two machines that each record a close before they hear of each other can still leave two closes, as before.
- **External surfaces.** The Work page, the message in Telegram that links one waiting card, and the phone route, which accepts Not important without a reason. No new route, field or stored value.
- **Rollback.** Revert the commit. No migration or state repair.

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

## Framework generality

The cards and buttons do not depend on the framework that runs the agent.

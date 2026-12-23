Harm. On 21 December 2026 the record held 23 approval requests and none was approved: 21 were withdrawn by us, 1 expired and 1 was superseded. The record does not show how many failed for lack of a button.
Smallest change. Put one Approve button on the card for an everyday tool request and post that card in the conversation that asked. Today that means opening, updating or merging a pull request on our own repository.
Left out. Every other request keeps its present path unchanged. The identity check the owner asked for on sensitive requests is not part of this change.

# Side effects of the Approve button in Telegram (Change B)

**Version / slug:** group-approval-card-change-b
**Date:** 2026-12-22
**Author:** Echo
**Tier:** 2
**Change class:** capability — ladder: not applicable: the switch arrives on, following the owner's agreement of 2 December to one tap for everyday decisions

## Summary of the change

The trust account path can post a card with one Approve button in the asking session's Telegram topic. The owner's tap goes through the typed reply's own single consumption. The code is in the trust journey service and store, the effect table, the Telegram adapter, the lifeline forward and the callback route. The switch is `trustJourney.telegramApproveTap`.

## Decision-point inventory

- `tapMayApprove` in `src/data/effect-kinds.ts` is new. It decides from the recorded request whether a tap may approve it.
- `tapApproves` in `src/core/trustJourney/accountPath.ts` is new. It checks the sender, card, chat, topic, code, expiry and acceptance.
- The typed reply's checks stay. Card lookup now also matches the chat id.

## 1. Over-block

An everyday request can miss its button. This happens when an update or merge names no pull request number or two different ones, or when the input cannot be read. The owner then gets today's typed card. A tap forwarded by an older lifeline is refused with an answer that typing still works.

## 1b. Simplest robust route

simplestRobustRoute: One button on the existing card, using the existing consumption.

- Second check at consumption. Harm it prevents: an acceptance withdrawn or a card replaced while the tap is being recorded would still approve. Ordinary work it can stop: none seen. Keep.
- Private card on request. Harm it prevents: with the button off or not shown, the owner has no way to approve a request whose card is in a topic. Cost: one extra message, only when the owner asks. Keep.

## 2. Under-block

An agent on this machine could forge a tap, exactly as it could forge a typed reply. The card and the acceptance message say so. An ordinary update that also changes the description text gets a button, and its card names the pull request but does not show the text. The exact input is on the dashboard.

## 3. Level-of-abstraction fit

The adapter and route carry Telegram's facts. The account path decides. The list of eligible actions sits beside the effect table it depends on.

## 4. Signal vs authority compliance

The owner's tap is the authority, with account-level consent only. The checks are exact comparisons with the recorded request. The tool's label and the button's own data never decide what is eligible.

## 4b. Judgment-point check

No new static heuristic at a competing-signals decision point. The eligible actions are a fixed list of three on one repository.

## 5. Interactions

- A tap and a typed reply share the same claim, so together they approve once.
- The callback route handles these taps before its general branch, which treats every tap as verified.
- A private card and a topic card can have the same message id. The lookup now uses the chat id as well.
- The rule in lesson L15 that a tap may not approve such an act gains one dated exception. Every other button keeps the rule.

## 6. External surfaces

Everyone in the Telegram group can read the card and the result. The card shows a plain sentence, never the raw input. The lifeline forward gains the chat type, the topic and whether the sender is a bot. No new route is added. The server logs the tool's name when a single tool request gets no button, including a listed action on another repository.

## 6b. Operator-surface quality

The owner acts from the phone, in the conversation where the work is. The card leads with the action and has one button. The typed way is one line on the card.

## 6c. Delight the user

No dashboard or app screen changes. The visible change is a Telegram message with one button.

## 7. Multi-machine posture

Replicated. The card's topic and the tap's receipt travel in the existing trust record. A tap that reaches a machine not handling approvals is answered there and approves nothing. A machine on an older version cannot read a topic card's record and treats that request as closed, so the agent must ask again if that machine takes over.

## 8. Rollback cost

Set the switch to `false` and restart the server. No new button is sent and an old one approves nothing. A request whose card is in a topic stays open, and sending its code in the private chat brings the typed card.

If the code is reverted, the older server treats those requests as closed and the agent must ask again. Approvals already given stay used. No stored record needs conversion.

## Conclusion

The change adds one way to give the same yes for three actions. It adds no standing permission and no stronger proof.

## Related work

This is the second part of the trust journey decision 5 amendment. It builds on Change A, which made the card reachable and readable. The specification is docs/specs/approval-card-change-b.md.

## Seen before

- **Searched:** The approval and Telegram button specifications, and the commits on the account path service.
- **Found:** Change A (#4954) repaired delivery and wording of the same cards and kept typed approval. The specification telegram-button-approval.md studied approval by tap on 19 October and built no button. The specification telegram-card-approval-buttons.md chose link buttons to the app on 3 December, because a forwarded tap does not prove the human owner.
- **Differs:** The owner agreed on 2 December to one tap for everyday decisions, Telegram included. This change accepts the earlier finding, claims account-level consent only and limits the tap to three actions.

## Evidence pointers

The 79 new unit tests are in tests/unit/trust-journey-approve-tap.test.ts and tests/unit/telegram-approve-tap-transport.test.ts. The route tests are in tests/integration/trust-approve-tap-routes.test.ts. The started-server test is in tests/e2e/trust-account-path-alive.test.ts.

## Class-Closure Declaration

unbounded-self-action: n/a. The change adds no loop, timer or retry. One request causes one attempt to send the button card and, only if that fails, one attempt to send the typed card. The private card is sent only when the owner asks for it. A tap is judged once.

## Second-pass review

**Reviewer:** Identity and Security Levels

The reviewer read the specification and overview on 22 December 2026 and accepted the design with four corrections, which were applied. The review of the code is separate.

The code review found three points on 22 December 2026: a wording that could say "already approved" while an approval was still being recorded, a check that did not compare the acceptance it had just read, and a tap accepted on a private card that never had a button. All three were corrected with tests. The reviewer then passed the corrected code, by reading it, without running the tests. After that, the notification check refused a second direct Telegram send in the new code. The card now uses the existing button send, sendOfferList, with an optional reply target. The owner-decision label and the result are unchanged.

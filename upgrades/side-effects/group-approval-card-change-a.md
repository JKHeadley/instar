Harm. From December 9 through December 21 at 19:37 PT, the Studio recorded 28 requests refused for lack of an approver. The log does not distinguish how many were due to app setup.
Smallest change. Use the existing private chat card during app setup for tool requests with a configured owner chat. Match its reply code to the exact request on the dashboard.
Left out. The approval button is separate. The short iPhone and Mac card with a matching code and one tap to the full input follows installation of Change A.

# Side effects of the approval card change (Change A)

**Version / slug:** group-approval-card-change-a
**Date:** 2026-12-21
**Author:** Echo
**Tier:** 2
**Change class:** correction — corrects: observed: during app-approval setup a tool's approval request was refused as no-approver before the owner's chat was tried, and cards showed raw JSON — surface: approval cards (owner chat, dashboard)

## Summary of the change

During app setup, a tool request can reach the owner's configured private chat. A one-action card describes the action in plain words. The existing six-character code identifies the corresponding dashboard row and its detail sheet. A shortened name can describe two different requests. The code lets the owner find the exact tool input before deciding.

## Related work

This implements the first part of the trust journey decision 5 amendment, extending the delivery path in docs/specs/approval-request-delivery.md. The separate button change stays outside this correction.

## Decision-point inventory

AccountPathService chooses the delivery channel once for new and repeated requests. A new tool request during setup still fails without a configured owner chat. Requests raised by the owner keep the device path. An accepted app still takes precedence. The existing acceptance and typed reply checks govern private chat.

## 1. Over-block

None added. A request that was refused in setup with an adapter configured now reaches the owner.

## 2. Under-block

Names can be shortened or shared. The card warns the owner to match its code with the dashboard before approving. A failed profile lookup makes no claim about whether the named agent has a profile. The original input and its hash still determine what the reply can approve.

## 3. Level-of-abstraction fit

The account path chooses the channel. The runtime writes the summary. The dashboard uses the request's existing code.

## 4. Signal vs authority compliance

Display names are labels. The code already appears in the request identifier. Knowing it alone cannot approve an action. Chat approval still requires a valid reply by the owner to the matching card.

## 4b. Judgment-point check

Fixed templates describe supported actions. The fallback names the service and operation. The owner checks the exact request and decides.

## 5. Interactions

Request limits, duplicate checks and expiry remain in force. A bound board policy still requires an accepted device. Existing setup guidance in the console remains unchanged.

## 6. External surfaces

The authenticated GET /trust/requests returns exactRequest and code for chat one-action requests. The private card and dashboard chat row use a short summary. The dashboard displays the input as text. Review caught a loss of detail on accepted devices. The correction preserves the previous exact disclosure in every native listing, even for chat requests, and the 3,000-character check on the full escaped summary.

## 6b. Operator-surface quality

The first user-visible change is a request in the configured private chat during setup. The dashboard row and detail sheet show the same code next to the request. “Show the exact request” reveals the tool and input.

## 6c. Delight the user

The two requests name the same recipient, so I use the code in each heading to match the chat card to its dashboard row and open the exact message. The first screenshots at 430 pixels exposed a clipped message, and the existing work-pre style now wraps the full request inside the sheet.

- Before: upgrades/side-effects/approval-card-shots/requests-before.png
- After: upgrades/side-effects/approval-card-shots/requests-after.png
- Before: upgrades/side-effects/approval-card-shots/details-before.png
- After: upgrades/side-effects/approval-card-shots/details-after.png

## 7. Multi-machine posture

The machine handling approvals uses its configured chat adapter. No new replication or delivery channel is introduced.

## 8. Rollback cost

Before reverting, let pending chat approvals finish or expire. Older servers can repeat full arguments in chat when resending or confirming requests. No records, grants or settings are migrated.

## Conclusion

The change makes existing cards reachable and readable without changing what counts as an approval.

## Second-pass review

**Reviewer:** Jobs and Projects

The reviewer checked the wording and matched two same-recipient requests in reverse order using the dashboard model. Review f163e63b covers delta cb20347d. The reviewer then requested preservation of device details and the original size check. The HTTP and device tests await the screen.

Jobs and Projects reviewed requests-before.png, requests-after.png, details-before.png and details-after.png on December 21 and concurred in review 0c3c87a3. The first row and its open sheet show the same code, and the full message fits. The reviewer also checked section 6c and the single wrapping class.

## Evidence pointers

The trust journey unit cases exercise the setup branches and reject a code on the wrong card. The governed effects integration test compares the private cards with the HTTP listing. The approval delivery lifecycle test covers acceptance and the typed reply.

## Class-Closure Declaration

Each request still covers one action and needs the owner's typed approval. The change creates no new job, retry or automatic response.

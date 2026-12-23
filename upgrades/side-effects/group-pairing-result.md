Three pairing prompts went quiet. We confirmed zero missed results because those attempts never reached approval.
Keep the verified invitation message number with its topic and use it for the pairing result.
Approval rules, buttons, notification settings and notices without that link stay unchanged.

# Telegram pairing progress and results

**Change class:** correction — corrects: observed: the pairing result sender lost the invitation message number and used ordinary quiet routing — surface: Telegram pairing progress and results

## Summary of the change

Tier 1. Four source files add 34 lines and remove 15. Four test files and three documents cover the two ingress paths and the existing topic record. The work focuses on tracing the message that a pairing answers. The reviewed list in `docs/notification-default-posture-baseline.json` counts seven sites in the routes file. The seventh covers pairing progress and results tied to the verified owner’s invitation in that topic.

## Decision-point inventory

The existing owner and invite checks precede the recipient record. The result sender looks up the invitation and topic. The existing notification gate decides delivery.

## 1. Over-block

Older records, other topics and invitations that lack a positive message number receive no special delivery. An ordinary notice may stay quiet.

## 1b. Simplest robust route

Use the existing topic record and the existing result category. The latest message in a topic could concern an unrelated request.

## 2. Under-block

The ID comes from the polling adapter or verified forward. Only the existing owner check and successful invitation intake reach the write. The lookup requires a matching recipient record. A refused tap cannot turn a dashboard hint into a requested result.

## 3. Level-of-abstraction fit

The adapter supplies the Telegram message number. The pairing handler knows which invitation caused each notice. The route supplies the category.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md a message number describes the origin of the result. It confers no approval or pairing rights.

## 4b. Judgment-point check

The send uses the stored recipient topic and message number for that invitation. Neither the result text nor a later message chooses the category.

## 5. Interactions

A new valid forward updates the link. A quiet receipt cannot serve as proof of delivery for a requested result. The existing failure reporter handles such a receipt.

## 6. External surfaces

Telegram can display intermediate progress, connection results and failures in the original topic. No message text or invitation secret is added to the record.

## 6b. Operator-surface quality

The owner can distinguish an approval from a successfully checked connection.

## 6c. Delight the user

The owner can keep using the conversation while the agents finish connecting.

## 7. Multi-machine posture

Each machine keeps the optional number in its own existing invitation topic file. Older readers ignore the extra field. A record without the number cannot claim special delivery.

## 8. Rollback cost

Revert the delivery change. No data migration or deletion is needed.

## Self-action

This change adds no retry, task or timer.

## Related work

The owner decision delivery correction covers the buttons. The existing mobile pairing outcome rule already recognizes a result linked to an operator message.

## Seen before

Three quiet prompts exposed the result path during review. No missed result is claimed for those attempts.

## Evidence pointers

The new reload test failed against the base. All 72 tests across the three focused unit files passed with the correction. The route and lifecycle tests cover the full path in the screen.

## Class-Closure Declaration

unbounded-self-action: n/a. The existing handshake emits the notices. No extra work is scheduled.

## Second-pass review

**Reviewer:** Operations

Operations checked both sources of message IDs, the owner check, recipient and topic matching, and handling of quiet receipts. The review requested a direct test of a failed approval. Operations checked that added case with the generated callback and verified the source was unchanged.

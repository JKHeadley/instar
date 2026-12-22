# Side Effects of Direct Owner Model Orders

**Version / slug:** group-owner-model-order
**Date:** 2026-12-21
**Author:** Echo
**Change class:** correction — corrects: observed: model orders from the owner failed for active conversations with no operator record — surface: Telegram topic profiles

## Summary of the change

A live owner message can name the old and new Claude models for one numbered topic or all matching local sessions. The server saves each eligible pin for the next launch. The response distinguishes saving a setting from switching a running session.

## Decision-point inventory

The Telegram handler checks the source and original message. The order handler resolves exact versions, snapshots matching sessions and claims the message. The profile writer checks the destination again under its existing lock. The restart worker recognizes this source during delayed work and startup.

## 1. Over-block

A session using an alias, a remote session or an unknown version cannot be identified as an exact match. Unrecognized wording follows normal routing. A new version must already be present in the catalog.

## 2. Under-block

A token request can supply text that looks like an order. The HTTP route constructs only its usual token principal. Owner attribution requires original human authorship and an exact command received on the Telegram path. Conflicting operators, shared destinations, changed placements and unavailable evidence exclude the destination.

## 3. Level-of-abstraction fit

The existing writer still controls validation, model tier conflicts, local model precedence, durable writes and disclosure. No new operator binding is created.

## 4. Signal vs authority compliance

The cited source establishes identity. The complete incoming command specifies the exact change. The stored receipt prevents a repeat and grants no permission. The model change is the only allowed field.

## 4b. Judgment-point check

No language model guesses scope. Extra clauses, negations and quotations do not match. The owner can use the existing proposal and confirmation flow for a different request.

## 5. Interactions

A Claude model transition currently uses fresh continuation. The writer leaves the live conversation alone. The next launch reads the saved model normally. The startup sweep and a previously queued restart must respect the same decision. Explicit later profile changes keep their existing behavior.

## 6. External surfaces

The existing Telegram response reports saved settings. The shared HTTP API, credentials, installed settings and dashboards are unchanged. New and existing agent instructions explain the command.

## 6b. Operator-surface quality

The response separates saved changes from those it could not confirm. It explains why running conversations stayed open.

## 6c. Delight the user

The owner need not visit every private conversation just to establish an operator record.

## 7. Multi-machine posture

Only local sessions under the receiving server and the same chat qualify. The existing placement snapshot includes ownership epochs. No new remote writes or credentials are involved.

## 8. Rollback cost

Reverting leaves saved model pins intact. Before returning to an older server, account for any scheduled pin whose live conversation still uses another model. The old boot sweep can restart it. A crash after the receipt is created can leave a partial batch. Read the saved profiles and issue a fresh order for any missing changes.

## Self-action

unbounded-self-action: n/a. One original event has one exclusive receipt and a finite snapshot. There is no retry loop, new scheduled job or automatic follow-up. The local receipt records identifiers and versions without the message text.

## Related work

The existing cross-topic confirmation flow handles owner replies to proposals. This change handles the direct command. The independent catalog update determines which model versions are available.

## Seen before

- **Searched:** Profile authorization, cross-topic proposals, model change classification and startup reconciliation.
- **Found:** The direct token write failed for unbound conversations. A successful alias pin could start a fresh conversation.
- **Differs:** The server can authorize the exact model command at owner ingress without forcing a restart.

## Evidence pointers

See the order cases in TopicProfileOrchestrator.test.ts, topic-profile-routes.test.ts and topic-profile-lifecycle.test.ts.

## Class-Closure Declaration

The scope covers exact version changes for matching local Claude sessions. Other settings, account moves, default changes and remote placement remain independent.

## Second-pass review

**Reviewer:** Operations and One Decision Card

Both independently read the three revisions and concurred on the final source. Operations reproduced the failed acknowledgement and verified the repair with successful delivery, a rejected promise and a synchronous exception for both message shapes. The second review distinguished a newly saved model from an earlier identical pin whose restart may already be scheduled. The review covers source and isolated evidence. It does not claim a live model change.

A compound order is recognized only after matching model catalog instructions. Earlier requests still reach the agent. A failed result message can leave the owner without the summary. The audit remains available. The local receipt lives under local-state, excluded from the file viewer and ordinary backups.

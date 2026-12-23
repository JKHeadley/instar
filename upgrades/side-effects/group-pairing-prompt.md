Three pairing attempts reached the server and zero approval prompts appeared in the conversation.
The two Telegram sends now identify pairing and backup consent questions as owner decisions.
The delivery limit, callback checks, outcome notices and unrelated notifications stay unchanged.

# Telegram owner decisions

**Change class:** correction — corrects: observed: three pairing prompts went to the quiet feed — surface: Telegram decision buttons

## Summary of the change

Tier 1. Four changed runtime lines in one adapter, one regression test and three documentation files. Most of the work verifies delivery under quiet settings.

## Decision-point inventory

The invitation and consent senders identify the kind of question. The existing notification gate decides delivery. The existing callback handlers decide who may answer.

## 1. Over-block

A topic can still reach its limit of ten owner decisions in ten minutes. Three attempts spread over 45 minutes fit that limit.

## 1b. Simplest robust route

Wrap each existing send at its source. Both keep their exact button layout. The private consent prompt retains its owner destination.

## 2. Under-block

Only these two producers supply the owner decision label here. A routine message in the same context stays quiet. The invitation continues to describe the remote owner as a claim.

## 3. Level-of-abstraction fit

The two producers know they are sending questions. The filter needs no text patterns or new preference.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the producer supplies the message category. The gate retains delivery authority and sending the card grants no access.

## 4b. Judgment-point check

The sender sets the category for the duration of the send, even inside a quiet context.

## 5. Interactions

Each question consumes the existing owner decision budget. Ordinary reports keep their own category.

## 6. External surfaces

The same Telegram conversations receive the same buttons. There is no additional recipient.

## 6b. Operator-surface quality

The recipient sees the agent name and can choose whether to pair. Consent to a backup remains private.

## 6c. Delight the user

The person can answer in the conversation where the invitation was sent.

## 7. Multi-machine posture

Each updated server uses the new categories when it handles a prompt. No state, keys or settings migrate.

## 8. Rollback cost

Revert the two wrappers to restore the previous routing. That can hide the questions again.

## Self-action

The senders create no jobs or retries.

## Related work

The existing owner decision offers use the same envelope. Pairing result notices use a separate delivery path that needs the original message ID.

## Seen before

The notification log recorded all three sends as uncategorized messages under the default quiet policy.

## Evidence pointers

The new case in tests/unit/notification-selectivity.test.ts received null on the original source. All 32 tests passed with both wrappers. The test uses the real gate and adapter with simulated Telegram transport.

## Class-Closure Declaration

unbounded-self-action: n/a. The change only identifies two existing sends and starts no new work.

## Second-pass review

**Reviewer:** Operations

Operations checked both wrappers against the package base and current main. The review confirmed the original destinations and callbacks, and identified the shared delivery limit. Removing either wrapper leaves that question exposed to an inherited quiet category.

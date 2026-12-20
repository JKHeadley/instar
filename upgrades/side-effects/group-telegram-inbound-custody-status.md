# Side-effects review for Distinguish receipt from confirmed Telegram delivery

**Change class:** capability — ladder: not applicable: the notices describe existing queue states without a rollout switch

## Composition

The single member is recorded in `telegram-inbound-custody-status.md`. When you send a Telegram message, the service can tell you that it got the message even if your session is busy. Waiting, confirmed delivery and expiry updates are off by default, even with notification filtering disabled. Turn on Telegram message delivery status to receive them in the original topic. A separate delivery confirmation requires evidence that your session received that exact message.

## Decision points and self-action

A bounded tracker matches the original message to its journal row. A restart can omit confirmation. Notices do not retry messages or clear reply tracking. Each machine uses its local journal.

## Signal and authority

The change grants no new access. The member record describes the decision boundaries. Shared checks and the independent review must be complete before publication.

## Rollback

Revert this single change to restore the previous behavior and records together. No stored data needs conversion.

## Second-pass review

**Reviewer:** Ladder Operations

The independent conflict review passed on 2026-12-19. The shared send path preserves the existing submission callbacks and admission checks. Delivery confirmation still requires evidence from the journal.

## Class-Closure Declaration

- **defectClass:** unbounded-self-action
- **closure:** guard
- **enforcementType:** ratchet
- **citation:** tests/unit/self-action-convergence.test.ts
- **howCaught:** One notice per custody transition, retired terminal rows, bounded confirmation projection and per-topic output limits.

- **Harm:** An answer could wait more than nine minutes because checks made while no computer could send used up the short retries.
- **Smallest change:** Check waiting replies on the first recovery tick after this computer regains permission to send. Preserve the short retries while permission is still unsettled.
- **Left out on purpose:** An answer that might already have been sent cannot take this shortcut. After 30 minutes the session must review an unsent answer.

# Side-Effects Review — Group: retry waiting Telegram replies when this computer can send again

**Version / slug:** `group-telegram-held-reply-recovery`

**Change class:** correction — corrects: observed: An answer could wait more than nine minutes because checks made while no computer could send used up the short retries. — surface: People waiting for a Telegram reply during a change of sending computer.

## Summary of the change

Check waiting replies on the first recovery tick after this computer regains permission to send. Preserve the short retries while permission is still unsettled.

## Composition

The single member is upgrades/side-effects/telegram-held-reply-recovery.md, with its plain record upgrades/side-effects/telegram-held-reply-recovery.eli16.md and its release fragment upgrades/next/telegram-held-reply-recovery.md.

## Decision-point inventory

The first successful check when the lease returns takes at most ten replies. Further replies keep their ordinary schedule. The same sender and thirty-minute limit apply.

## 1. Over-block

The existing sender checks the current lease and records its attempt before delivery. The early check cannot authorize a send.

## 2. Under-block

An answer that might already have been sent cannot take this shortcut. After 30 minutes the session must review an unsent answer.

## 3. Level-of-abstraction fit

Simplest sound route: The first successful check when the lease returns takes at most ten replies. Further replies keep their ordinary schedule. The same sender and thirty-minute limit apply.

## Framework generality

Retry waiting Telegram replies when this computer can send again.

## 4. Signal and authority

The existing sender checks the current lease and records its attempt before delivery. The early check cannot authorize a send. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The review distinguishes never attempted replies from uncertain outcomes and checks recovery while no machine can send.

## 6. External surfaces

People waiting for a Telegram reply during a change of sending computer.

## 7. Multi-machine posture

The existing sender checks the current lease and records its attempt before delivery. The early check cannot authorize a send.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

Check waiting replies on the first recovery tick after this computer regains permission to send. Preserve the short retries while permission is still unsettled. Compare the first return of permission with the recorded send and check the delivery receipt for a second copy.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new job or retry loop is created. A settling check makes no delivery attempt. A successful store read consumes the first-return opportunity even if a send fails. A recorded local start or an uncertain delivery cannot re-enter the early path. The existing thirty-minute limit returns an unsent answer for review.

## Evidence pointers

tests/e2e/telegram-origin-forward-lifecycle.test.ts, tests/integration/telegram-origin-forward-on-standby.test.ts, tests/unit/held-notice-honesty.test.ts, tests/unit/telegram-origin-forward-on-standby.test.ts. Compare the first return of permission with the recorded send and check the delivery receipt for a second copy.

## Seen before

- **Searched:** src/commands/server.ts, src/messaging/telegram-origin/OriginStore.ts, src/messaging/telegram-origin/OriginStoreBackend.ts, src/messaging/telegram-origin/TelegramOriginRuntime.ts
- **Who calls it:** People waiting for a Telegram reply during a change of sending computer.
- **Reused:** The first successful check when the lease returns takes at most ten replies. Further replies keep their ordinary schedule. The same sender and thirty-minute limit apply.
- **Not used:** An answer that might already have been sent cannot take this shortcut. After 30 minutes the session must review an unsent answer.

## Constitution check

The review checked 113 standards.

- Judgment Within Floors. The ten-item batch already bounds each store read. It limits work during recovery without rejecting the eleventh reply. The ordinary check still handles that reply. We have no measurement that ten is the optimal size.
- The existing thirty-minute limit governs automatic delivery. It returns an old answer to its author for review because a conversation may have moved on. The author can still decide whether to send it.
- Capacity Safety. The existing recovery timer considers a finite set of waiting messages. No check adds a new message. Each successful local start removes an item from early eligibility, and the existing age limit ends recovery even if the lease keeps changing.

## Second-pass review

**Reviewer:** Machine Stewardship reviewed the timing. No Security Stalls reviewed duplicate delivery.
**Verdict:** PASS by code review.

The first check after the sending computer regains the lease can find an unattempted reply during a 57-second window. The store records a local start before sending. A successful read selects at most ten replies. Further replies wait for their scheduled checks. A failed store read leaves the opportunity open.

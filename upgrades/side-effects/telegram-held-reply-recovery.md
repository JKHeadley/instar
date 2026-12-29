# Retry waiting Telegram replies when this computer can send again: side effects

**Change class:** correction — corrects: observed: An answer could wait more than nine minutes because checks made while no computer could send used up the short retries. — surface: People waiting for a Telegram reply during a change of sending computer.

Tier 1. Runtime file: src/commands/server.ts, src/messaging/telegram-origin/OriginStore.ts, src/messaging/telegram-origin/OriginStoreBackend.ts, src/messaging/telegram-origin/TelegramOriginRuntime.ts. Test file: tests/e2e/telegram-origin-forward-lifecycle.test.ts, tests/integration/telegram-origin-forward-on-standby.test.ts, tests/unit/held-notice-honesty.test.ts, tests/unit/telegram-origin-forward-on-standby.test.ts.

- **Harm removed.** An answer could wait more than nine minutes because checks made while no computer could send used up the short retries.
- **Smallest change.** Check waiting replies on the first recovery tick after this computer regains permission to send. Preserve the short retries while permission is still unsettled.
- **Left out on purpose.** An answer that might already have been sent cannot take this shortcut. After 30 minutes the session must review an unsent answer.
- **Over-block and under-block.** An answer that might already have been sent cannot take this shortcut. After 30 minutes the session must review an unsent answer.
- **Failure.** The existing sender checks the current lease and records its attempt before delivery. The early check cannot authorize a send.
- **Does the server wait?** The first successful check when the lease returns takes at most ten replies. Further replies keep their ordinary schedule. The same sender and thirty-minute limit apply.
- **Layer and authority.** The existing sender checks the current lease and records its attempt before delivery. The early check cannot authorize a send. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The existing sender checks the current lease and records its attempt before delivery. The early check cannot authorize a send.
- **External surfaces.** People waiting for a Telegram reply during a change of sending computer.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: after installation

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

## Framework generality

Retry waiting Telegram replies when this computer can send again.

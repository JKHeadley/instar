# Agents remember which messages needed no reply: side effects

**Change class:** correction — corrects: observed: An agent that had already decided a message needed no reply could do the same work again when a second copy arrived. — surface: A sender can see that the receiver recognised a repeated message. A fresh message still reaches the receiver.

Tier 1. Runtime file: src/config/ConfigDefaults.ts, src/core/PostUpdateMigrator.ts, src/core/devGatedFeatures.ts, src/core/types.ts, src/data/feature-ladders.json, src/scaffold/templates.ts, src/server/routes.ts, src/threadline/InboundIdLedger.ts. Test file: tests/e2e/threadline/inbound-id-ledger-alive.test.ts, tests/integration/threadline-relay-agent-dedup.test.ts, tests/integration/threadline/inbound-id-ledger.test.ts, tests/unit/PostUpdateMigrator-inboundIdLedger.test.ts, tests/unit/a2a-inbound-id-ledger.test.ts.

- **Harm removed.** An agent that had already decided a message needed no reply could do the same work again when a second copy arrived.
- **Smallest change.** By default, agents keep a local record of message numbers for two weeks. This record lets the receiver skip a repeated message when it knows the first copy needed no reply.
- **Left out on purpose.** An explicit choice stays in force across updates. Setting threadline.inboundIdLedger.enabled to false turns the record off.
- **Over-block and under-block.** On agents where automatic resending is already enabled, the ledger lets the sender make up to four more attempts to deliver an unanswered message and issue a notice afterward, but only when the records show that no answer arrived. The first attempt counts toward the limit of five. Copies follow at equal intervals. When a message is waiting for a busy session or a queued start, the receiving computer holds back matching copies from the same sender in the same conversation for one minute from first arrival. This works with the same message number or a new one. Restarting clears that short memory. If the first attempt fails with nothing waiting, the sender can try again immediately. If a busy session reports a failure later, the original minute still applies. A message already handed over can arrive again with the same number and a note that it is a resent copy.
- **Failure.** If the record is full or unavailable, the receiver admits the message. A sender without reliable reply history waits.
- **Does the server wait?** The receiver records an accepted identifier before processing the message. The record costs local storage and a database write. The lookup adds no model call.
- **Layer and authority.** An explicit setting takes precedence. Sender verification and permissions stay in force. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The history belongs to the receiving computer. Another computer can have a different history.
- **External surfaces.** A sender can see that the receiver recognised a repeated message. A fresh message still reaches the receiver.
- **Rollback.** Set threadline.inboundIdLedger.enabled to false to disable the record on a receiver. Reverting the default alone leaves explicit settings and existing local history in place.
- LIVE: on with the installation unless explicitly disabled

## Seen before

An agent that had already decided a message needed no reply could do the same work again when a second copy arrived.

## Constitution check

On 29 December 2026 at 10:48 Pacific, one completed review checked 113 standards and identified seven points, each answered in the record.
The existing retention period bounds storage. After a record expires, a late copy may be delivered again. This change leaves the period configurable and does not promise suppression beyond it.

The existing sender limits attempts, so a long outage can outlast delivery. It spaces attempts evenly. Increasing delays remain a separate concern. This change keeps the sender off unless explicitly enabled and leaves its schedule alone.

The receiving computer records its own decision. Another computer cannot assume that a local handoff happened there. A change of receiver can therefore repeat work.

The record itself initiates no sends. For agents that already use automatic resending, reply history can allow the sender to resume. With the default attempt limit the first send and at most four further attempts exhaust the allowance. An answer ends the retries and unknown reply history prevents resending. The sender can issue its existing notice after exhaustion.


The local relay already reserves matching content for one minute. The clock starts on first arrival and repeats do not extend it. A failed attempt with nothing waiting releases the reservation after the failure is recorded. If a pending injection later fails to confirm delivery, text can still be in the prompt. Keeping the original deadline limits double starts at the cost of delaying a legitimate retry for the remainder of that minute.

The comparison uses the same sender, thread and content. A different message number alone is insufficient to distinguish a sender retry from a deliberately repeated request. An identical new request can therefore be suppressed within that minute. The window is local and disappears on restart. Only the receiving computer can establish its own decision. A peer report can annotate a copy but cannot safely establish that this receiver should drop it.

The sender's existing interval and attempt limit are configurable policy choices. This change does not establish an optimal schedule or add exponential backoff. A single bounded replay does not demonstrate aggregate behavior under a sustained outage. The trial checked one restart and did not reach exhaustion.

## Framework generality

The receiver uses the same local record across session engines.

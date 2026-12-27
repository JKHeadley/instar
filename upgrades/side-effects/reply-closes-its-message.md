# A Reply Closes The Message It Answers: side effects

**Change class:** correction — corrects: observed: on 26 December 2026 test runs on the version before this change showed that an answer which names a certain message can leave that message waiting and close another one — surface: the delivery records of messages between agents (src/server/routes.ts, src/threadline)

Tier 1. Runtime file: src/commands/server.ts, src/server/routes.ts, src/monitoring/A2ARedeliverySentinel.ts and the existing Threadline admission, outbox, transport and accounting modules.. Test file: The exact reply unit tests, local HTTP route tests, real relay lifecycle tests, redelivery wiring tests and timed-sync-wiring-alive lifecycle test..

- **Harm removed.** An answer could leave the intended message waiting or clear a different one. Optional resend and escalation could then repeat a question that had already been answered.
- **Smallest change.** Carry the caller's explicit reply reference through existing send and retry paths. Save one accounting choice per admitted reply before updating the outgoing message. Record the fresh number of a resent copy against its original message.
- **Left out on purpose.** Forwarding through a standby machine is a separate existing omission. Legacy or retried admissions whose first accounting choice is unknown remain conservative. No resend or delivery setting is enabled.
- **Over-block and under-block.** A supplied miss clears nothing; a reference-absent message still selects one oldest eligible same-peer thread row. Recorded retries reuse the first decision. Local verification off permits only same-thread accounting, never a failed-proof exception.
- **Failure.** Tracker or ledger failures are logged and do not block accepted message dispatch. Missing outgoing rows clear nothing. If saving the fresh copy association throws after sending, the sweep undercounts success and may send another copy. The admission decision commits before the separate outgoing-row update; a stop or tracker write failure between them can leave that row waiting until the same reply is admitted again.
- **Does the server wait?** No new timer, model call or retry loop. Existing resend cadence, caps, receipt watches and transport timeouts remain.
- **Layer and authority.** Delivery bookkeeping only. Existing send permissions, approval gates and verified-peer requirements retain authority. Checking-off local accounting is not identity proof. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Selection belongs to the machine holding the outgoing accounting row; a missing local row clears nothing. A supplied reference is carried through the local and relay paths changed here. Standby forwarding still omits it and is handled separately. Team ownership, visibility, sharing and action permissions remain unchanged.
- **External surfaces.** Existing send/reply HTTP responses and delivery-status records. One new refusal text for a malformed reference: "inReplyTo must be one nonempty printable message ID." No new page, user prompt, setting or notification text.
- **Rollback.** Revert the code change. Additive accounting columns and copy rows can remain unused; no destructive database rollback is required.
- LIVE: on with the installation

## Seen before

- **Searched:** the existing send handler, reply permission checks, durable outbox, inbound admission ledger and outgoing delivery tracker.
- **Found:** each already stores part of the needed evidence, while resend discarded the fresh copy number.
- **Extend:** keep those stores and their existing entry points; record one exact accounting choice and copy association.

## Constitution check

Standards-Conformance Gate: completed one run against the corrected-source review, checked true, 113 standards, three possible violations. The findings concerned the single-message accounting rule, standby forwarding and its separate follow-up. One inbound reply commits one final row choice because the protocol provides one exact reference and cannot prove that an unreferenced answer closes several questions; allowing a replay to select another row would falsely clear it. Standby forwarding is a known omission tracked in the separately assigned forwarding repair (S1424), ordered after this member. That omission remains a disclosed limitation of this package. These explanations were added after the completed run; no second run or zero-findings result is claimed. No code changed.

## Framework generality

The common server handles messages from Claude Code, Codex CLI and Gemini CLI. No framework-specific authorization is added.

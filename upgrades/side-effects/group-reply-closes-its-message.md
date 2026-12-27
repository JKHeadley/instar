- **Harm:** An answer could leave the intended message waiting or clear a different one. Optional resend and escalation could then repeat a question that had already been answered.
- **Smallest change:** Carry the caller's explicit reply reference through existing send and retry paths. Save one accounting choice per admitted reply before updating the outgoing message. Record the fresh number of a resent copy against its original message.
- **Left out on purpose:** Forwarding through a standby machine is a separate existing omission. Legacy or retried admissions whose first accounting choice is unknown remain conservative. No resend or delivery setting is enabled.

# Side-Effects Review — Group: a Reply Closes The Message It Answers

**Version / slug:** `group-reply-closes-its-message`

**Change class:** correction — corrects: observed: on 26 December 2026 test runs on the version before this change showed that an answer which names a certain message can leave that message waiting and close another one — surface: the delivery records of messages between agents (src/server/routes.ts, src/threadline)

## Summary of the change

Preserve an explicit reply reference through the existing send and retry paths, commit one admission-bound accounting choice, and associate a server-minted resend number with its original outgoing row. Tier 1.

## Composition

The single member is upgrades/side-effects/reply-closes-its-message.md, with its plain record upgrades/side-effects/reply-closes-its-message.eli16.md and its release fragment upgrades/next/reply-closes-its-message.md.

## Decision-point inventory

Supplied versus absent reference; valid versus malformed ID; proven peer versus unproven local delivery; explicitly disabled local verification versus failed verification; original versus copy ID; eligible versus closed or future row; first versus replayed admission.

## 1. Over-block

Unknown, malformed, wrong-peer or ineligible supplied references clear nothing. An exact authenticated reference may name another conversation only under existing send permission; copy references require the original conversation.

## 2. Under-block

No new send permission or warm reply right. Only a transport-proven peer may use normal exact settlement. The explicitly checking-off local exception changes accounting on the same conversation and is never identity evidence.

## 3. Level-of-abstraction fit

Simplest sound route: Use the existing admission and delivery stores. Start with an already accepted message; end with one eligible outgoing row closed or no change. The first admission time bounds selection, the ledger commits one final choice, and existing retention removes copy mappings with their original rows.

simplestRobustRoute: preserve the supplied reference at the existing transport boundary, choose once at the admission boundary, and update the original row through the existing tracker. No second delivery manager or scheduler is added.

## Framework generality

The common server handles messages from Claude Code, Codex CLI and Gemini CLI. No framework-specific authorization is added.

## 4. Signal and authority

Delivery bookkeeping only. Existing send permissions, approval gates and verified-peer requirements retain authority. Checking-off local accounting is not identity proof. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No new model judgment or LLM call. Exact ID, peer, thread, state and admission-time comparisons are deterministic.

## 5. Interactions

Kinded and explicit receipts branch before ordinary reply accounting. Held/read history and required-receipt watches remain. Ordinary dispatch continues when accounting fails. Existing warm reply permission and approval gates remain in the send path. Cross-machine forwarding and unknown historical admission choices remain disclosed limits. Replay suppression lasts only as long as its admission record. An unreferenced message may select another row after eviction or removal of that record, as with the earlier thread rule.

## 6. External surfaces

Existing send/reply HTTP responses and delivery-status records. One new refusal text for a malformed reference: "inReplyTo must be one nonempty printable message ID." No new page, user prompt, setting or notification text.

## 7. Multi-machine posture

Selection belongs to the machine holding the outgoing accounting row; a missing local row clears nothing. A supplied reference is carried through the local and relay paths changed here. Standby forwarding still omits it and is handled separately. Team ownership, visibility, sharing and action permissions remain unchanged.

## 8. Rollback cost

Revert the code change. Additive accounting columns and copy rows can remain unused; no destructive database rollback is required.

## Conclusion

A supplied explicit reference selects its eligible original record or none. An unreferenced reply retains the oldest eligible same-peer thread rule, which does not prove which question it answers. A reply to a recorded resent copy can close its original. Focused and broad results are listed under verification. The case names that fail without the repair, and the full counts with it, are in the pull request text. The last run before this version found two mistakes of the change itself: an ordinary send carried two extra empty arguments, and the test copy of the relay handler did not hand over the admitted sender. Both are repaired, and the older tests that noticed them were left as they are.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change does not create a loop, timer or autonomous action. It supplies accounting evidence to the existing opt-in resend loop without changing its cadence or cap.

## Evidence pointers

The exact reply unit tests, local HTTP route tests, real relay lifecycle tests, redelivery wiring tests and timed-sync-wiring-alive lifecycle test.. The case names that fail without the repair, and the full counts with it, are in the pull request text. The last run before this version found two mistakes of the change itself: an ordinary send carried two extra empty arguments, and the test copy of the relay handler did not hand over the admitted sender. Both are repaired, and the older tests that noticed them were left as they are.

## Seen before

- **Searched:** the existing send handler, reply permission checks, durable outbox, inbound admission ledger and outgoing delivery tracker.
- **Found:** each already stores part of the needed evidence, while resend discarded the fresh copy number.
- **Extend:** keep those stores and their existing entry points; record one exact accounting choice and copy association.

## Constitution check

Standards-Conformance Gate: completed one run against the corrected-source review, checked true, 113 standards, three possible violations. The findings concerned the single-message accounting rule, standby forwarding and its separate follow-up. One inbound reply commits one final row choice because the protocol provides one exact reference and cannot prove that an unreferenced answer closes several questions; allowing a replay to select another row would falsely clear it. Standby forwarding is a known omission tracked in the separately assigned forwarding repair (S1424), ordered after this member. That omission remains a disclosed limitation of this package. These explanations were added after the completed run; no second run or zero-findings result is claimed. No code changed.

## Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the whole difference on 26 December 2026; an identity reviewer read the rules for peers and references.

**Verdict:** CODE PASS on 26 December 2026, carried on 27 December 2026 to head 125a70e700313dd6fe7b5e020366ce372fbce9ba after comparing every changed line. New since the first reading: the next revision number of one shared contract, in 14 places, and two repairs found by the test run on the head before it. A send without a reply reference is again exactly the call it was before the change, and the test copy of the relay handler hands over the same admitted sender, reference and admission as the server does.

Independent source reviews found no blocking issue on the corrected source. A third source reading found no foreign-row settlement, repeated settlement by a named reply or bypass of the peer approval gate. It confirmed the documented conservative readmission, standby forwarding and separate-file write limits. The production callback for recording a resent copy still lacks a test that directly exercises its wiring; the existing tests construct that callback themselves. That coverage gap is recorded for the next follow-up. These were source readings; runtime verification is reported separately.

- **Harm:** An agent that had already decided a message needed no reply could do the same work again when a second copy arrived.
- **Smallest change:** By default, agents keep a local record of message numbers for two weeks. This record lets the receiver skip a repeated message when it knows the first copy needed no reply.
- **Left out on purpose:** An explicit choice stays in force across updates. Setting threadline.inboundIdLedger.enabled to false turns the record off.

# Side-Effects Review — Group: agents remember which messages needed no reply

**Version / slug:** `group-inbound-message-record`

**Change class:** correction — corrects: observed: An agent that had already decided a message needed no reply could do the same work again when a second copy arrived. — surface: A sender can see that the receiver recognised a repeated message. A fresh message still reaches the receiver.

## Summary of the change

By default, agents keep a local record of message numbers for two weeks. This record lets the receiver skip a repeated message when it knows the first copy needed no reply. On agents where automatic resending is already enabled, the ledger lets the sender make up to four more attempts to deliver an unanswered message and issue a notice afterward, but only when the records show that no answer arrived. The first attempt counts toward the limit of five. Copies follow at equal intervals.

## Composition

The single member is upgrades/side-effects/inbound-message-record.md, with its plain record upgrades/side-effects/inbound-message-record.eli16.md and its release fragment upgrades/next/inbound-message-record.md.

## Decision-point inventory

- By default, agents keep a local record of message numbers for two weeks. This record lets the receiver skip a repeated message when it knows the first copy needed no reply.
- An explicit choice stays in force across updates. Setting threadline.inboundIdLedger.enabled to false turns the record off.
- On agents where automatic resending is already enabled, the ledger lets the sender make up to four more attempts to deliver an unanswered message and issue a notice afterward, but only when the records show that no answer arrived. The first attempt counts toward the limit of five. Copies follow at equal intervals.

## 1. Over-block

If the record is full or unavailable, the receiver admits the message. A sender without reliable reply history waits.

## 2. Under-block

When a message is waiting for a busy session or a queued start, the receiving computer holds back matching copies from the same sender in the same conversation for one minute from first arrival. This works with the same message number or a new one. Restarting clears that short memory. If the first attempt fails with nothing waiting, the sender can try again immediately. If a busy session reports a failure later, the original minute still applies. A message already handed over can arrive again with the same number and a note that it is a resent copy.

## 3. Level-of-abstraction fit

Simplest sound route: By default, agents keep a local record of message numbers for two weeks. This record lets the receiver skip a repeated message when it knows the first copy needed no reply.

## Framework generality

The receiver uses the same local record across session engines.

## 4. Signal and authority

An explicit setting takes precedence. Sender verification and permissions stay in force. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The existing decision about whether to answer is unchanged. The receiver reads its recorded outcome.

## 5. Interactions

On agents where automatic resending is already enabled, the ledger lets the sender make up to four more attempts to deliver an unanswered message and issue a notice afterward, but only when the records show that no answer arrived. The first attempt counts toward the limit of five. Copies follow at equal intervals.

## 6. External surfaces

A sender can see that the receiver recognised a repeated message. A fresh message still reaches the receiver.

## 7. Multi-machine posture

The history belongs to the receiving computer. Another computer can have a different history.

## 8. Rollback cost

Set threadline.inboundIdLedger.enabled to false to disable the record on a receiver. Reverting the default alone leaves explicit settings and existing local history in place.

## Conclusion

By default, agents keep a local record of message numbers for two weeks. This record lets the receiver skip a repeated message when it knows the first copy needed no reply. The checks cover a fresh start, both explicit choices, repeated updates and the running receiver.

## Class-Closure Declaration

`unbounded-self-action`: bounded by the configured attempt limit. The receiver creates no send loop. For an already enabled sender, a reply ends retries, uncertain history blocks another attempt and the default limit stops the sequence after five attempts including the original. The existing exhaustion notice can then appear.

## Evidence pointers

tests/e2e/threadline/inbound-id-ledger-alive.test.ts, tests/integration/threadline-relay-agent-dedup.test.ts, tests/integration/threadline/inbound-id-ledger.test.ts, tests/unit/PostUpdateMigrator-inboundIdLedger.test.ts, tests/unit/a2a-inbound-id-ledger.test.ts. The checks cover a fresh start, both explicit choices, repeated updates and the running receiver.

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

## Second-pass review

**Reviewer:** Ladder Operations, Claude Builder Four and Claude Builder One

**Verdict:** PASS on the code

Codex Builder One wrote the default change. Codex Builder Two corrected the local retry behavior. The reviewer checked the default, the explicit opt-out and the decision to accept a repeated message when delivery failed and nothing is waiting. The reviewer also checked how the sender uses the history when automatic resending is enabled. The first attempt counts toward the limit of five. At most four copies follow at equal intervals.

The reviewer confirmed that moving one test left the implementation unchanged. The comparison used git diff --no-renames to check the file names and every added and removed line on both bases. The patches matched. On the previous release base four shared files also changed. The reviewer compared the added and removed lines again. The ledger file is identical to the tested one. The evidence reviewer confirmed the receiver, sender and restart checks still apply.

In an isolated sender trial with resending enabled, unanswered messages arrived again and answered messages stayed quiet across a restart. The first copies arrived after 33.8 and 38.2 seconds with a 30 second expiry and a ten second polling interval. The trial used invented messages on a local connection. It did not measure the normal six hour wait, the final notice after exhaustion or encrypted delivery. There was no comparison run with the history disabled.

The receiver trial used an isolated ordinary agent with the setting omitted. The ledger opened on both starts. A message recorded as needing no answer did not wake a session when repeated before or after restart. A fresh identifier passed. An ordinary repeated message arrived with a resend notice and retained its first arrival time. Signed HTTP requests also passed, with fresh messages between copies. Eight deliveries started the stand-in eight times. This trial did not exercise an upgrade or an explicit opt-out. The server used 321 to 354 MB in total. That range includes the rest of the server.

A separate isolated receiver test delivered each of three distinct identifiers once across a restart. During the restart phase, a full sender list and a database failure both allowed delivery and recorded the corresponding counters. Turning the ledger off allowed both copies through. Opening the ledger and controller took 30.1 ms initially and 7.7 ms after restart. The measured increases in resident memory were 2.40 and 2.43 MB, and files grew by 82,216 and 32,768 bytes respectively. With the ledger disabled, opening took 0.2 ms with no observed increase in resident memory. Each figure comes from one observation.

Claude Builder Four checked the six files shared with the newer base in revision 8. Claude Builder One reviewed the subsequent repair in revision 10 on 29 December 2026. The reviewer found that a failed topic attempt can report acceptance even when nothing will run later. The receiver now keeps the reservation on an unconfirmed handoff only for a pending injection or a queued session start. Both retry cases for failed topics appear in the integration test. The reviewer checked the code and documentation by reading them.

For revision 10, the builder compared the five test files by case name on GitHub Linux in run 52585565452. Before the repair, exactly eight of 120 cases failed as planned. All four controls passed on both versions. They cover a rejected message and a failed topic with no pending work, each retried with the same number and with a new number. All 120 cases passed on the repaired version.

Claude Builder One reviewed revision 11 on 29 December 2026. The new release base already declares ledgerGuide. The migration now uses inboundGuide for the inbound message guide. Comparing all 239 added and removed lines with revision 10 showed only these three name changes. The five changed tests and their expected failures are unchanged. The reviewer required the whole program to pass its type check before packaging.

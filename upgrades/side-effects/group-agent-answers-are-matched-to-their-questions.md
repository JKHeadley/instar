# Side-Effects Review — Group: one agent reply can name all it answers, and the conversation is read before a repeat

**Version / slug:** `group-agent-answers-are-matched-to-their-questions`

**Change class:** capability — ladder: not applicable: an exact reference and the records of a conversation extend the existing accounting of messages between agents without a new trigger, permission or way of sending

1. **Harm, one per member:** (1) One answer can address several earlier questions, but it could name only one of them. The others could stay in the waiting list and be asked again. No count of real cases is claimed. (2) A message that had arrived could be sent again or reported as not delivered, and a reply without a reference could count for the wrong question. No count of real cases is claimed.
2. **Smallest change:** (1) The sender can name all the messages it answers, beside the one reference that exists. The server checks that all belong to the same conversation and the same agent. LIVE: on with the installation. (2) Before a repeat or a notice of silence the server reads the proven records of the conversation. The automatic receipt names the message it belongs to. Repeats stay off unless somebody switched them on, and the notice of silence runs only on development agents. LIVE: on with the installation.
3. **Left out:** (1) Permissions, the choice of the receiver, the checks who the other agent is, other conversations, and replies that name one message. (2) New ways of sending, guessing an answer from its text, the checks who the other agent is, and the separate mark for a message that needs no answer.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| One reply between agents can name every question it answers | group-agent-answers-are-matched-to-their-questions.md | upgrades/side-effects/agent-answers-are-matched-to-their-questions.eli16.md |
| Agent messages are checked against the conversation before they are repeated | group-agent-answers-are-matched-to-their-questions.md | upgrades/side-effects/agent-answers-are-matched-to-their-questions.eli16.md |

The second member stands on the first, and they change some files one after the other. The joined run tests both together. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one lets a reply between agents name every question it answers, and one looks into the conversation before a message is repeated or an agent is called silent, and a later one is built on an earlier one. One test run serves them, and they are undone from the last one back.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the several answers a revert does. For the look before a repeat a revert does.

## Side-effects questions

1. **Over-block:** An invalid list settles nothing, and the questions keep waiting. A question whose receipt cannot be tied to it stays unknown. It is not sent again and nobody is told that it was lost. It stays readable for 30 days.
2. **Under-block:** If the list cannot be saved, no question counts as answered; the message itself still goes its way. With more than 100 unanswered messages to one agent the check of silence is inconclusive, and no notice is sent.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** The list gives nobody a right: it changes no receiver, opens no other conversation and approves nothing for a person. A receipt proves delivery and never a decision of a person. No right, receiver or conversation changes. See docs/signal-vs-authority.md.
5. **Interactions:** The second member stands on the first and uses its list of answered messages. Replies that name one message work as before. The look uses the list of answered messages of the other member and changes nothing about how that list is chosen.
6. **External surfaces:** One optional value of the send tool between agents and one sentence for a list that is not valid; Where repeats or the notice of silence are switched on: fewer of them that are wrong.
7. **Multi-machine posture:** A message passed on between machines of the same agent keeps its list. Another machine repeats only the first saved choice. A message passed on between machines keeps the agent it came from and its conversation. An older agent that sends no reference leaves the question unknown.
8. **Rollback cost:** revert the commit, or one member's files. A reply names one message again. Saved rows stay and do no harm. The earlier way of counting returns. Added marks stay for their usual time.

## Framework generality

The tool and the server are the same for every engine. The records are kept by the server and are the same for every engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The several answers, on 28 December 2026: all planned cases fail without the change, and all 18,072 cases of 139 files pass with it.
- The look before a repeat, on 28 December 2026: exactly the 59 planned cases fail without the change, and all 3,135 cases of 303 files pass with it, none skipped.

## 6b. Operator-surface quality

No page changes for the several answers. No page changes for the look before a repeat.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. No loop and no repeat is added. The existing sweep stays bounded; no new timer and no new loop.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** A reply could name one earlier message only. A reply without a reference counted for the oldest question.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the several answers; one run for the look before a repeat), every run completed; every point is answered in the member's record: One completed run for the several answers, one point, answered in the record of the change, One completed run for the look before a repeat, three points, all answered in the record of the change.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: One agent reply can name all the questions it answers

- **Harm:** one answer can address several earlier questions, but a single reply reference accounts for only one. The other questions can remain waiting and be asked again.
- **Smallest change:** carry an optional list of exact message references beside the existing anchor, check that they all belong to that original conversation and peer, and save the eligible selections before settling them.
- **Left out on purpose:** authorization, destination selection, peer identity checks, cross-conversation ownership and the existing single-reference behavior.

### Summary of the change

An optional inReplyToIds list is normalized around the existing inReplyTo anchor and preserved through ordinary MCP, HTTP, local and relay paths, the authenticated holder, canonical outbox and recovery. Validation keeps every reference in the same original thread and proven peer. The inbound ledger durably records exact eligible selections and reuses them across namespaces and restart. Single-reference behavior remains unchanged.

### Decision-point inventory

The deterministic list validator checks shape, anchor membership, peer and original conversation; exact eligibility is decided independently per reference. No LLM judgment or new authorization decision is introduced.

### 1. Over-block

Malformed, anchorless, foreign-peer or foreign-conversation lists settle nothing. A valid anchor with absent or already settled extras still settles its other valid matches.

### 2. Under-block

A list never grants destination authority, settles an unrelated question or picks the oldest pending row. Restart reuses saved selections instead of choosing newly eligible questions.

### 3. Level-of-abstraction fit

Simplest sound route: the existing exact-reference admission and forwarding paths; no second tracker or new message transport.

### Framework generality

Shared server and Threadline tool handling applies to all supported session frameworks.

### 4. Signal and authority

Explicit message references are data for exact accounting, never a new destination, permission or peer identity. The existing singular anchor controls authorization. Team posture: the list accounts only for agent-to-agent delivery rows in the one already admitted conversation. It grants no person a role or share, exposes no other conversation, changes no owner-signed team record, and cannot approve or complete a person's work. A peer-message answer is not an owner decision. Existing audience and send authorization remain with their current admission paths; every extra reference is constrained to the anchor's original thread, so it cannot widen that audience. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The mechanical join retains refusal-notice capability metadata and plaintext transport evidence alongside the explicit reference list. Ordinary paired-send classification accepts a well-formed list, and recovery checks all canonical references. Several people may participate in the existing conversation under its current sharing rights. The change neither reads another conversation nor changes those rights. The independent review checks the same-thread and authenticated-peer constraints; it is not a new audit of all existing team access.

### 6. External surfaces

The agent tool accepts an optional reference list and explains a malformed list. There is no new person-facing page or approval.

### 7. Multi-machine posture

Authenticated forwarding between the same agent's machines preserves the explicit list. Another admission namespace replays only the first saved eligible selections.

### 8. Rollback cost

Revert the change. Existing rows and additive saved reference metadata keep their existing retention; old single-reference messages remain compatible.

### Conclusion

One reply can account for several explicitly named questions while keeping conversation and authorization boundaries intact. Across four joined green receipts, all 18,072 distinct cases in 139 files passed: 17,621 unit, 385 HTTP integration and 66 lifecycle cases, none skipped. Overlapping files are counted once. The current-head focused row passed all 657 cases in 14 files, including the route-boundary guard and no-silent-fallbacks. The unchanged original red head produced all 25 exact planned failures among 359 own cases; the reviewer explicitly retained that red head. All report digests and planned failure names were checked.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. There is no background job or pending runtime action created by this feature. Existing ledger retention and delivery status rules continue to apply.

### Evidence pointers

tests/e2e/threadline/inbound-id-ledger-alive.test.ts, tests/integration/threadline-relay-send-priority.test.ts, tests/unit/PostUpdateMigrator-a2aRelayForward.test.ts, tests/unit/ThreadlineClient-wire-thread.test.ts, tests/unit/a2a-cross-machine-route.test.ts, tests/unit/exact-reply-outbox.test.ts, tests/unit/exact-reply-replay.test.ts, tests/unit/exact-reply-settlement.test.ts, tests/unit/threadline-mcp-send-path.test.ts, tests/unit/threadline-standing-peer-send.test.ts, tests/unit/threadline/ThreadlineMCPServer.test.ts, tests/unit/feature-delivery-completeness.test.ts, tests/e2e/threadline/conversation-keystone-wiring.test.ts. Across four joined green receipts, all 18,072 distinct cases in 139 files passed: 17,621 unit, 385 HTTP integration and 66 lifecycle cases, none skipped. Overlapping files are counted once. The current-head focused row passed all 657 cases in 14 files, including the route-boundary guard and no-silent-fallbacks. The unchanged original red head produced all 25 exact planned failures among 359 own cases; the reviewer explicitly retained that red head. All report digests and planned failure names were checked.

### Seen before

- **Searched:** ordinary sending, local and relay delivery, holder forwarding, the admission ledger, ordinary-send classification and interrupted-session recovery.
- **Found:** exact single-reference settlement and a durable first-admission choice already exist.
- **Differs:** an explicit same-conversation list now travels through those existing paths; it does not add another destination or authorization anchor.

### Constitution check

Checked once on 28 December 2026 at 08:59:08 UTC against 113 standards. Result: one possible team-posture issue, addressed explicitly below and accepted by the independent source reviewer. The checker reported no degraded reading.

The conformance check read 113 standards and raised one possible issue under "An Instar Agent Always Serves a Team". The paper now states the team posture explicitly: these are agent delivery-accounting rows, not a person's work item, sharing grant or approval. The optional list cannot authorize a send, route to another conversation, widen its audience or change an owner-signed team record. It stays inside the anchor's original thread and the same authenticated peer. An acknowledgement of an agent message does not approve or complete a person's work. Existing admission and audience authorization remain in their current paths. The independent source review verified the exact thread, peer and authorization boundaries. This change does not claim a new audit of all pre-existing team access. No source change is justified by the checker assuming this bookkeeping creates human sharing authority.

### Second-pass review

**Reviewer:** Echo, independent No Security Stalls session; not the implementation author.
**Verdict:** PASS on the code at 7136c69c628b0489b6697585d3f7b58198b9e6df on 716c29074a5c519d1ccbc78f2c75baf37aa468c3.

The reviewer confirms all264own product lines equal the prior sealed4959 in order; main changed other places of four shared files. Only the keystone test differs beyond the earlier checked tests. Its route ends at the next registration; the actual gate precedes the spawn. Removing the gate or moving it after the spawn makes the same test red, as independently tried on this source. Source approval f89bd24a includes the carried red head; its208own lines preserve the original25failure plan. Current14-file focused row passed657cases with no failures or skips, including the keystone and no-silent-fallbacks tests. Report digests were independently verified. Whole-program types for7136c69c are green and their report digest was also verified. The earlier seal did not land, and no publication or installation is claimed.

No person-facing page changed; no page pictures are owed. The existing authorization anchor, proven peer and original-thread limits remain unchanged. The package review will read only the paper and source difference.

Tier 1. Runtime file: src/commands/server.ts, src/core/MeshRpc.ts, src/core/PostUpdateMigrator.ts, src/monitoring/A2ARedeliverySentinel.ts, src/scaffold/templates.ts, src/server/routes.ts, src/threadline/A2ADeliveryTracker.ts, src/threadline/InboundIdLedger.ts, src/threadline/ListenerSessionManager.ts, src/threadline/StandingPeerSend.ts, src/threadline/ThreadlineBootstrap.ts, src/threadline/ThreadlineEndpoints.ts, src/threadline/ThreadlineMCPServer.ts, src/threadline/autoAck.ts, src/threadline/client/MessageEncryptor.ts, src/threadline/client/ThreadlineClient.ts, src/threadline/inboundIdLedgerWiring.ts, src/threadline/mcp-http-client.ts, src/threadline/recordInboundAck.ts, src/threadline/relayForward.ts. Test file: tests/e2e/threadline/inbound-id-ledger-alive.test.ts, tests/integration/threadline-relay-send-priority.test.ts, tests/unit/PostUpdateMigrator-a2aRelayForward.test.ts, tests/unit/ThreadlineClient-wire-thread.test.ts, tests/unit/a2a-cross-machine-route.test.ts, tests/unit/exact-reply-outbox.test.ts, tests/unit/exact-reply-replay.test.ts, tests/unit/exact-reply-settlement.test.ts, tests/unit/threadline-mcp-send-path.test.ts, tests/unit/threadline-standing-peer-send.test.ts, tests/unit/threadline/ThreadlineMCPServer.test.ts, tests/unit/feature-delivery-completeness.test.ts, tests/e2e/threadline/conversation-keystone-wiring.test.ts.

- **Harm removed.** One answer can address several earlier questions, but a single reply reference accounts for only one. The other questions can remain waiting and be asked again.
- **Smallest change.** Carry an optional list of exact message references beside the existing anchor, check that they all belong to that original conversation and peer, and save the eligible selections before settling them.
- **Left out on purpose.** Authorization, destination selection, peer identity checks, cross-conversation ownership and the existing single-reference behavior.
- **Over-block and under-block.** An invalid list leaves questions waiting. Ordinary single-reference handling remains available unchanged.
- **Failure.** If durable list admission cannot be recorded, the list settles no questions. Delivery continues under its existing outcome rules; absence of settlement is never presented as proof that a message was answered.
- **Does the server wait?** No model call or deliberate wait is added. The list uses the existing bounded admission and delivery paths.
- **Layer and authority.** Explicit message references are data for exact accounting, never a new destination, permission or peer identity. The existing singular anchor controls authorization. Team posture: the list accounts only for agent-to-agent delivery rows in the one already admitted conversation. It grants no person a role or share, exposes no other conversation, changes no owner-signed team record, and cannot approve or complete a person's work. A peer-message answer is not an owner decision. Existing audience and send authorization remain with their current admission paths; every extra reference is constrained to the anchor's original thread, so it cannot widen that audience. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Authenticated forwarding between the same agent's machines preserves the explicit list. Another admission namespace replays only the first saved eligible selections.
- **External surfaces.** The agent tool accepts an optional reference list and explains a malformed list. There is no new person-facing page or approval.
- **Rollback.** Revert the change. Existing rows and additive saved reference metadata keep their existing retention; old single-reference messages remain compatible.
- LIVE: on with the installation

### Seen before

- **Searched:** ordinary sending, local and relay delivery, holder forwarding, the admission ledger, ordinary-send classification and interrupted-session recovery.
- **Found:** exact single-reference settlement and a durable first-admission choice already exist.
- **Differs:** an explicit same-conversation list now travels through those existing paths; it does not add another destination or authorization anchor.

### Constitution check

Checked once on 28 December 2026 at 08:59:08 UTC against 113 standards. Result: one possible team-posture issue, addressed explicitly below and accepted by the independent source reviewer. The checker reported no degraded reading.

The conformance check read 113 standards and raised one possible issue under "An Instar Agent Always Serves a Team". The paper now states the team posture explicitly: these are agent delivery-accounting rows, not a person's work item, sharing grant or approval. The optional list cannot authorize a send, route to another conversation, widen its audience or change an owner-signed team record. It stays inside the anchor's original thread and the same authenticated peer. An acknowledgement of an agent message does not approve or complete a person's work. Existing admission and audience authorization remain in their current paths. The independent source review verified the exact thread, peer and authorization boundaries. This change does not claim a new audit of all pre-existing team access. No source change is justified by the checker assuming this bookkeeping creates human sharing authority.

### Framework generality

Shared server and Threadline tool handling applies to all supported session frameworks.

## Member: Check the conversation before repeating a message

- **Harm:** a received message can be repeated or called undelivered, while an unreferenced reply can be assigned to the wrong question.
- **Smallest change:** read authenticated references and recorded resend identities before retry or silence decisions, and attach the admitted message ID to automatic receipts.
- **Left out on purpose:** new transports, text-based answer guessing, peer identity changes and the separate no-answer-needed report marker.

### Summary of the change

ThreadReplyReconciler checks authenticated ledger references and resend identities before recovery. Exact plain receipts prove delivery alone. Automatic receipts carry only the admitted message ID. Unknown evidence suppresses retry and silence without settlement. Health and warning validation use the same current undelivered-row predicate.

### Decision-point inventory

Evidence is answered, received, pending or unknown. Exact references select only their original question. Current queued, waiting or unacknowledged held states prove receipt; a later dropped or refused state does not preserve that evidence. The peer warning checks the same rows counted by peerHealth.

### 1. Over-block

A question whose receipt cannot be tied to it stays unknown. It is not sent again and nobody is told that it was lost. It stays readable for 30 days; an exact reference arriving during that period can settle it. Ordinary cleanup then removes the row even if it is still unknown. The red fixtures show that the prior implementation instead guessed an earlier question as answered. The number of older peers without exact references has not been measured.

### 2. Under-block

An exact receipt never answers a question. An unreferenced message never settles the oldest row. Questions sent later are untouched. Unknown within the current warning set prevents a silence claim; older received questions outside that set cannot hide later queued delivery.

### 3. Level-of-abstraction fit

Simplest sound route: The existing admission ledger, conversation log, delivery tracker and monitor; no second transport or background loop.

### Framework generality

Server-side tracking applies to all frameworks using Threadline. Missing or unavailable ledger evidence is unknown.

### 4. Signal and authority

An authenticated peer receipt proves delivery, never a human decision or substantive answer. Metadata stays with its verified peer and original conversation. No role, share, audience or destination permission changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

This child is based on sealed S1424 and preserves its exact reply-list selection and replay. Signed refusals settle nothing and do not enter reply history. Existing conversation audiences and peer authentication remain unchanged. The repair reads admitted metadata and grants no team role or access.

### 6. External surfaces

Existing waiting rows remain visible. Exact received rows no longer inflate pendingCount or stale status. No new page or approval flow is added.

### 7. Multi-machine posture

Exact local and relay receipts resolve only to their recorded question or resend original. Authenticated forwarding preserves the peer and original conversation.

### 8. Rollback cost

Revert the change. Additive reference metadata retains its ordinary lifetime. Legacy unreferenced evidence becomes unknown rather than guessed.

### Conclusion

Recovery follows evidence for each message, keeping delivery separate from a substantive answer. The Mini full runtime row passed all 3,135 cases in 303 files: 2,654 unit, 337 HTTP integration and 144 lifecycle cases, none skipped. Every one of the 299 requested consumer files was present; automatic selector additions account for the other four. The short row passed 925 cases; overlap is counted only once. The red row produced exactly all 59 planned failures among 591 cases; full names and error messages were read. Whole-program types passed on carried head 43c19e42.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The existing sweep stays bounded and paged. All tracker states, including unknown, have ordinary 30-day retention. There is no new autonomous loop or timer. With more than 100 current unanswered deliveries to one peer, the warning check is inconclusive and no notice of silence is sent. That is a loss of warning coverage, not proof the peer is reachable.

### Evidence pointers

tests/e2e/threadline/ack-never-acked-alive.test.ts, tests/e2e/threadline/inbound-id-ledger-alive.test.ts, tests/e2e/threadline/local-handoff-receipt-alive.test.ts, tests/integration/a2a-redelivery-wiring.test.ts, tests/integration/threadline/ack-never-acked.test.ts, tests/integration/threadline/inbound-id-ledger.test.ts, tests/integration/threadline/local-message-has-one-thread.test.ts, tests/unit/A2ARedeliverySentinel.test.ts, tests/unit/PostUpdateMigrator-a2aRelayForward.test.ts, tests/unit/a2a-peer-dark.test.ts, tests/unit/exact-reply-local-and-redelivery.test.ts, tests/unit/exact-reply-replay.test.ts, tests/unit/exact-reply-settlement.test.ts, tests/unit/exact-reply-unrecorded.test.ts, tests/unit/feature-delivery-completeness.test.ts, tests/unit/recordInboundAck.test.ts, tests/unit/threadline/ack-stage-wiring.test.ts, tests/unit/threadline/autoAck.test.ts. The Mini full runtime row passed all 3,135 cases in 303 files: 2,654 unit, 337 HTTP integration and 144 lifecycle cases, none skipped. Every one of the 299 requested consumer files was present; automatic selector additions account for the other four. The short row passed 925 cases; overlap is counted only once. The red row produced exactly all 59 planned failures among 591 cases; full names and error messages were read. Whole-program types passed on carried head 43c19e42.

### Seen before

- **Searched:** existing delivery tracker, receipt paths, inbound ledger, reply replay and peer-health monitor.
- **Found:** exact references, durable admission and delivery handoff records.
- **Differs:** the recovery decision reconciles these records and automatic receipts identify the admitted message.

### Constitution check

Checked once on 28 December 2026 at 14:13:42 UTC against 113 standards. The checker was not degraded and returned three possible findings. An independent source reviewer read all three and accepted these dispositions without a source change or hold.

The 100-row limit under Judgment Within Floors is retained as an explicit coverage cost. With more than 100 current unanswered deliveries to one peer, the warning check is inconclusive and no notice of silence is sent. That is a loss of warning coverage, not proof the peer is reachable.

For Close the Loop, the older-peer limitation is stated without claiming permanent visibility or recovery: A question whose receipt cannot be tied to it stays unknown. It is not sent again and nobody is told that it was lost. It stays readable for 30 days; an exact reference arriving during that period can settle it. Ordinary cleanup then removes the row even if it is still unknown. The red fixtures show that the prior implementation instead guessed an earlier question as answered.

For Structure Decides Alone Only on an Exact Match, suppressing automatic retry on unknown evidence is the decided evidence rule. The authenticated peer has shown on that same conversation that it received something; repeating an unidentified earlier question could duplicate it. Exact references still identify and resolve each question independently. The change does not claim that no message can be lost, and text is never used to guess coverage.

### Second-pass review

**Reviewer:** Echo, independent Claude Builder One session; not the implementation author.
**Verdict:** PASS on carried fix 43c19e42 and red 29e393d6.

Independent code PASS by Claude Builder One, who did not author the change. The reviewer read the complete change and its repair differences, then independently compared the carry to fix 43c19e42 and red 29e393d6 on parent 2f4aff74. Both own-line sequences are unchanged. The shared release changes write no reply reference and settle no question.

The reviewer disposed all three constitutional possible findings without a source change or hold. More than 100 current deliveries loses warning coverage. Unknown rows suppress retry and silence claims and remain readable only for the ordinary 30-day retention period. A later exact reference can resolve them within that period. These costs are explicit; no claim of complete lost-message coverage is made. Normal runtime receipts are now verified: all 3,135 cases in 303 files passed, none skipped, and all 59 planned failures appeared by exact full name with their expected missing behavior. Whole-program types passed on carried head 43c19e42. The final package check remains owed.

Tier 1. Runtime file: site/src/content/docs/reference/threadline-internals.md, src/commands/server.ts, src/core/PostUpdateMigrator.ts, src/monitoring/A2ARedeliverySentinel.ts, src/scaffold/templates.ts, src/server/routes.ts, src/threadline/A2ADeliveryTracker.ts, src/threadline/InboundIdLedger.ts, src/threadline/ThreadReplyReconciler.ts, src/threadline/ThreadlineEndpoints.ts, src/threadline/autoAck.ts, src/threadline/client/ThreadlineClient.ts, src/threadline/recordInboundAck.ts. Test file: tests/e2e/threadline/ack-never-acked-alive.test.ts, tests/e2e/threadline/inbound-id-ledger-alive.test.ts, tests/e2e/threadline/local-handoff-receipt-alive.test.ts, tests/integration/a2a-redelivery-wiring.test.ts, tests/integration/threadline/ack-never-acked.test.ts, tests/integration/threadline/inbound-id-ledger.test.ts, tests/integration/threadline/local-message-has-one-thread.test.ts, tests/unit/A2ARedeliverySentinel.test.ts, tests/unit/PostUpdateMigrator-a2aRelayForward.test.ts, tests/unit/a2a-peer-dark.test.ts, tests/unit/exact-reply-local-and-redelivery.test.ts, tests/unit/exact-reply-replay.test.ts, tests/unit/exact-reply-settlement.test.ts, tests/unit/exact-reply-unrecorded.test.ts, tests/unit/feature-delivery-completeness.test.ts, tests/unit/recordInboundAck.test.ts, tests/unit/threadline/ack-stage-wiring.test.ts, tests/unit/threadline/autoAck.test.ts.

- **Harm removed.** A received message can be repeated or called undelivered, while an unreferenced reply can be assigned to the wrong question.
- **Smallest change.** Read authenticated references and recorded resend identities before retry or silence decisions, and attach the admitted message ID to automatic receipts.
- **Left out on purpose.** New transports, text-based answer guessing, peer identity changes and the separate no-answer-needed report marker.
- **Over-block and under-block.** With more than 100 current unanswered deliveries to one peer, the warning check is inconclusive and no notice of silence is sent. That is a loss of warning coverage, not proof the peer is reachable. A question whose receipt cannot be tied to it stays unknown. It is not sent again and nobody is told that it was lost. It stays readable for 30 days; an exact reference arriving during that period can settle it. Ordinary cleanup then removes the row even if it is still unknown. The red fixtures show that the prior implementation instead guessed an earlier question as answered.
- **Failure.** Missing, damaged, truncated or inconclusive history is unknown. No answer or receipt is invented. A bookkeeping failure cannot turn uncertainty into an answer.
- **Does the server wait?** No model call is added. Bounded history reads are cached per conversation during a sweep, invalidated on new messages and cleared after each sweep. Paging prevents old unknown rows from hiding later ones.
- **Layer and authority.** An authenticated peer receipt proves delivery, never a human decision or substantive answer. Metadata stays with its verified peer and original conversation. No role, share, audience or destination permission changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Exact local and relay receipts resolve only to their recorded question or resend original. Authenticated forwarding preserves the peer and original conversation.
- **External surfaces.** Existing waiting rows remain visible. Exact received rows no longer inflate pendingCount or stale status. No new page or approval flow is added.
- **Rollback.** Revert the change. Additive reference metadata retains its ordinary lifetime. Legacy unreferenced evidence becomes unknown rather than guessed.
- LIVE: on with the installation

### Seen before

- **Searched:** existing delivery tracker, receipt paths, inbound ledger, reply replay and peer-health monitor.
- **Found:** exact references, durable admission and delivery handoff records.
- **Differs:** the recovery decision reconciles these records and automatic receipts identify the admitted message.

### Constitution check

Checked once on 28 December 2026 at 14:13:42 UTC against 113 standards. The checker was not degraded and returned three possible findings. An independent source reviewer read all three and accepted these dispositions without a source change or hold.

The 100-row limit under Judgment Within Floors is retained as an explicit coverage cost. With more than 100 current unanswered deliveries to one peer, the warning check is inconclusive and no notice of silence is sent. That is a loss of warning coverage, not proof the peer is reachable.

For Close the Loop, the older-peer limitation is stated without claiming permanent visibility or recovery: A question whose receipt cannot be tied to it stays unknown. It is not sent again and nobody is told that it was lost. It stays readable for 30 days; an exact reference arriving during that period can settle it. Ordinary cleanup then removes the row even if it is still unknown. The red fixtures show that the prior implementation instead guessed an earlier question as answered.

For Structure Decides Alone Only on an Exact Match, suppressing automatic retry on unknown evidence is the decided evidence rule. The authenticated peer has shown on that same conversation that it received something; repeating an unidentified earlier question could duplicate it. Exact references still identify and resolve each question independently. The change does not claim that no message can be lost, and text is never used to guess coverage.

### Framework generality

Server-side tracking applies to all frameworks using Threadline. Missing or unavailable ledger evidence is unknown.

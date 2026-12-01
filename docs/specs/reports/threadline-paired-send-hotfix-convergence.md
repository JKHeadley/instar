# Convergence Report — Threadline verified peer send hotfix

related-work-review-sha256: 2253b6d60f1e6a98f8c8b782d6c44229b368606c7e17790309099eb20c1b568e

## Cross-model review: codex-cli:gpt-6.2-astra

Five Codex CLI reviews completed. Security, integration, deployment, scaling, lessons and decision-completeness reviewers read the revised candidate. Identity separately checked the production boundary and each successive code delta.

## ELI10 Overview

Instar started requesting an approval for every Threadline message because its outgoing safety check could not identify the recipient. The temporary route checks the exact key from a completed pairing, verifies that the outgoing conversation belongs to that peer and checks the current permission the owner approved. The approval states that it includes people the owner pairs later. Instar keeps using the ordinary approval path for other messages.

The server can report that it submitted an encrypted message. It takes a separate record from the receiving agent to show it arrived. The guarded release enables the path for a standalone agent. A pool needs a separate owner approval that explains the stale-permission risk. An operator can shut the route off and restart.

## Original vs Converged

The first candidate accepted some settings as proof and could select a conversation from past activity. The final design requires a consent record for the disclosed scope and one existing conversation assigned to the exact peer. It also refuses situations that depend on identifying a particular revived or warm session.

## Iteration summary

| Round | Review | Changes |
| --- | --- | --- |
| 1 | Security, integration, lessons and independent Astra | Reused the identified pinned-transport prototype, required an exact thread and source, clarified local submission, exposed peer scope and tied it to the approval digest. |
| 2 | Internal reruns, Identity and independent Astra | Required the normal route authentication and added a direct unauthenticated dispatch test. Documented the existing lease checks and limits of local fencing. |
| 3 | Independent Astra and standards check | Made the standing-path delivery evidence mandatory during rollout. Specified that disabling the path preserves a current scoped grant but requires a fresh admission after restart. Checked for overlapping one-use authorization implementations. |
| 4 | Independent Astra, standards check and Identity | Chief replaced the startup opt-in with a standalone default. Identity identified a revocation risk on pooled failover. Production checks now require a trustworthy topology and a separate governed owner decision before a pool can use standing sends. |
| 5 | Independent Astra and Identity | Explicitly disclosed that after revocation an obsolete decision can be used until the sender sees the change or stops serving. Lease renewal does not imply replication freshness. Tested legacy receipt refusal, a configured pool with a self-only inventory, the distinct pool approval, and narrowing it. |

## Proportion

Tier 2, five external rounds after the authorized scope changed and independent production boundary review. The affected routes control outbound communication.

## Left behind

A relay-enforced distributed epoch fence and unattended opt-in across multiple sending machines remain outside the temporary patch. ACT-1701 tracks the independent relay fence. The attended update observes a standalone sender, or a pool only once there is an authenticated exact owner risk decision. The public release is not restricted to the observed installation. Disablement preserves the scoped approval record but discards unconsumed process-local admissions.

## Full findings catalog

- Security found the settings-only policy shortcut, caller-asserted session context and implicit thread affinity unsafe to use as authority. The candidate now uses recorded owner proof, independently checks warm and status-only commitments, and binds the explicitly assigned thread.
- Integration found that the transport response overstated delivery and that a configured pool could lack its lease dependency. Local submission is now reported separately and a configured pool requires its lease coordinator.
- Lessons and decision completeness found gaps in the first-send bootstrap and rollout evidence. The first thread uses ordinary approval. The rollout records the path and authenticated receipt in both directions.
- Independent Astra found missing related-work provenance, unspecified old proof behavior, unauthenticated caller ambiguity, the pooled transfer limit, and ambiguous rehearsal success criteria. The exact prototype and targeted searches are recorded. The server binds the scope in new proof receipts, refuses unauthenticated dispatch, and requires standing-path evidence.
- Standards review returned a fit with possible violations for fixed admission capacity and TTL, machine-local activation and a complete fleet rollout. The design bounds the temporary in-process cache and permits fresh evaluation without another owner card. The authorized public release enables the guarded path for standalone agents. Pool activation remains closed unless the owner records a separate acceptance of the disclosed risk. A relay-side fence remains outstanding and normal lease renewal is no evidence of replication freshness. The final dispatch rereads local authority and thread restrictions after asynchronous routing. The existing MCP client reports ambiguous submission as unknown with no automatic retry.

## Convergence verdict

The production boundary and release scope are defined. The remaining release proof requires an exact green receipt, Identity concurrence on the final tree and an attended update record. Production delivery remains to be verified.

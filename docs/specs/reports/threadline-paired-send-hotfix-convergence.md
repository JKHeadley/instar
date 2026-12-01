# Convergence Report — Threadline verified peer send hotfix

related-work-review-sha256: 2a48fb35ccd30c1366514d25d2e0f90244142c81c2526e524bb9b5a823db3a18

## Cross-model review: codex-cli:gpt-6.2-astra

Three Codex CLI reviews completed. Security, integration, deployment, scaling, lessons and decision-completeness reviewers read the revised candidate. Identity separately checked the production boundary and each successive code delta.

## ELI10 Overview

Instar started requesting an approval for every Threadline message because its outgoing safety check could not identify the recipient. The temporary route checks the exact key from a completed pairing, verifies that the outgoing conversation belongs to that peer and checks the current permission the owner approved. The approval states that it includes people the owner pairs later. Instar keeps using the ordinary approval path for other messages.

The server can report that it submitted an encrypted message. It takes a separate record from the receiving agent to show it arrived. Rollout starts with an attended test and the switch defaults to off.

## Original vs Converged

The first candidate accepted some settings as proof and could select a conversation from past activity. The final design requires a consent record for the disclosed scope and one existing conversation assigned to the exact peer. It also refuses situations that depend on identifying a particular revived or warm session.

## Iteration summary

| Round | Review | Changes |
| --- | --- | --- |
| 1 | Security, integration, lessons and independent Astra | Reused the identified pinned-transport prototype, required an exact thread and source, clarified local submission, exposed peer scope and tied it to the approval digest. |
| 2 | Internal reruns, Identity and independent Astra | Required the normal route authentication and added a direct unauthenticated dispatch test. Documented the existing lease checks and limits of local fencing. |
| 3 | Independent Astra and standards check | Made the standing-path delivery evidence mandatory during rollout. Specified that disabling the opt-in pauses a current scoped grant and requires a fresh admission after restart. Checked for overlapping one-use authorization implementations. |

## Proportion

Tier 2, three external rounds and independent production boundary review. The affected routes control outbound communication.

## Left behind

A relay-enforced distributed epoch fence and unattended opt-in across multiple sending machines remain outside the temporary patch. The attended pilot requires a fixed serving machine with opt-in disabled and the old process stopped before any planned transfer. Disablement preserves the scoped approval record. The receipt binding, an unavailable path and the restart behavior are covered separately by focused fixtures. The combined disable, restart and re-enable check remains part of attended verification.

## Full findings catalog

- Security found the settings-only policy shortcut, caller-asserted session context and implicit thread affinity unsafe to use as authority. The candidate now uses recorded owner proof, independently checks warm and status-only commitments, and binds the explicitly assigned thread.
- Integration found that the transport response overstated delivery and that a configured pool could lack its lease dependency. Local submission is now reported separately and a configured pool requires its lease coordinator.
- Lessons and decision completeness found gaps in the first-send bootstrap and rollout evidence. The first thread uses ordinary approval. The rollout records the path and authenticated receipt in both directions.
- Independent Astra found missing related-work provenance, unspecified old proof behavior, unauthenticated caller ambiguity, the pooled transfer limit, and ambiguous rehearsal success criteria. The exact prototype and targeted searches are recorded. The server binds the scope in new proof receipts, refuses unauthenticated dispatch, and requires standing-path evidence.
- Standards review returned a fit with possible violations for fixed admission capacity and TTL, machine-local activation and a complete fleet rollout. The design bounds the temporary in-process cache and permits fresh evaluation without another owner card. The opt-in is limited to supervised test evidence, with development advancement reviewed after that evidence and a separate fleet plan. It retains the existing monotonic lease self-fence and makes no claim of relay fencing. The fixed-machine limit remains an activation prerequisite.

## Convergence verdict

The production boundary and release scope are defined. The remaining release proof requires an exact green receipt, Identity concurrence on the final tree and an attended rollout record.

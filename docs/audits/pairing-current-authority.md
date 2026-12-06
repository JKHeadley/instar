---
audit: pairing-current-authority
target-pattern: Authority decisions derived from stale profiles or absent and unmeasurable stored trust.
search-surface: Trust-manager reads, mutations, credential and operation checks, reload/save/audit, standing sends, pinned sends, inbound and replication consumers.
standing-guard: tests/unit/threadline/trust-profile-read-failure.test.ts
blind-spot-class: stale-or-unmeasurable-authority
standard-response-kind: no-change
standard-response-ref: docs/STANDARDS-REGISTRY.md
standard-response-article-id: iterative-audit-to-convergence
standard-response-article: Iterative Audit to Convergence
standard-response-rationale: The existing article already requires full-surface re-audit after fixes; earlier reviews revisited reported lines while adjacent state transitions escaped.
---

# Pairing Current-Authority Audit

Status: the final external findings were independently attributed and narrowly corrected under Identity27536d27. Independent source/test concurrence and405exact-tree focused passes are recorded below. Final packet review and Identity release admission remain held. No global zero-new audit or clean external verdict is invented.

## Meta-insight

How it arose: Stored trust was originally converted to an empty map on broad read failure. Correcting that exposed adjacent cases where absent directory targets or cached profile objects were mistaken for current authoritative state.

Why prior controls missed it: A quarantine-flag check covered the corrupt interval but not the later successful-reload transition; read ENOENT described a missing link target rather than the profile entry itself. Reported-line reviews did not follow the complete authority lifecycle and all consumers. The existing iterative-convergence standard already requires that wider sweep; the corrective response is actual lifecycle regressions and a full post-fix re-audit, not a new constitutional rule.

## Frame

Classify current manager or consumer authorization from stale or unknown state as required-fix; current-map relookup and typed refusal as preserved-invariant; external filesystem concurrency and arbitrary snapshots outside manager decisions as accepted-boundary only with explicit evidence and reason. Identity is the security-side approver. The Chief's bounded escalation rule applies to repeated corrected external passes; do not claim convergence after a stopped or timed-out pass.

## Round 1

Search angles: Name searches for load, reload, profiles, permissions and credential checks; structural tracing of profile-returning APIs into consumers; content review of missing-file probes, map replacement and supplied-object decisions.
Surface delta: Expanded beyond the reported two lines to the whole manager and standing, inbound, pinned-send and replication consumers.

| Location | Behavior | Bucket | Disposition |
| --- | --- | --- | --- |
| src/threadline/AgentTrustManager.ts:1730 | A dangling profile symlink reads ENOENT and can be accepted as pristine authority. | required-fix | fixed:tests/unit/threadline/trust-profile-read-failure.test.ts |
| src/threadline/AgentTrustManager.ts:1397 | Supplied verified profile can authorize after successful repair removes its peer from the current map. | required-fix | fixed:tests/unit/threadline/trust-profile-read-failure.test.ts |
| src/threadline/AgentTrustManager.ts:519 and src/threadline/InboundMessageGate.ts:437 | Allowed-operation list omits current explicit blocks; inherited inbound policy discrepancy requires Identity classification. | security-scope-decision | deferred:docs/specs/paired-agent-recovery.md |

New findings this round: 3


## Explicit Boundaries

Current guarded map access and pre-save checks detect backing changes against validated raw bytes. No cross-process CAS protects an external writer racing between validation and replacement. Parsing does not authenticate replacement provenance, current grants or revocation freshness. Existing save/audit error swallowing is not repaired, so no general durable-revocation guarantee is claimed. Watch/off behavior retains its configured observational semantics. These are documented limits rather than new discoveries in the final re-sweep.

The current blockedOperations list omission is an adjacent permission defect, outside the load/reload-staleness target. Identity assigned it and the persisted-via/Finish-pause issue as a separate High change owned by Echo and reviewed by Identity. Neither is waived or represented as repaired here. Final security admission is still required.

## Round 2

Search angles: Re-read every manager accessor, trust mutation, credential/permission check and private profile helper; follow current-map values structurally through standing admission/dispatch, outbound credential and pinned-send funnels, inbound/legacy checks, receipt handling, replication and local trust consumers; verify load/reload/save and new transition fixtures.
Surface delta: Full original surface revisited after fixes, including repaired omission, same-name replacement, current downgrade and key-change cases plus actual bootstrap with a dangling profile link.

No new findings in the defined target class. Both direct required fixes are closed by current-map peer/key binding and explicit no-follow profile/audit absence checks. The previously identified adjacent permission defect remains separately tracked; no new issue was hidden by narrowing a changed line.

New findings this round: 0


## Round 3

Search angles: Complete external review with the full manager, standing-send, inbound and credential consumers; independent verification of optional pin/pause fields and actual inbound caller error handling; immutable main comparison distinguishes existing unsafe behavior from newly reachable errors.
Surface delta: Expanded the state-transition sweep to full identity-pin validity and persisted derived pause indicators, plus the exact typed-refusal API boundary. Main baseline d3504d3f64c72a1f6665b6b5f517d7b4059c3f27 establishes inherited versus introduced behavior.

| Location | Behavior | Bucket | Disposition |
| --- | --- | --- | --- |
| src/threadline/AgentTrustManager.ts:1397 | Missing or unbound current key can satisfy credential eligibility; already present behaviorally on main. | inherited-security-scope | fixed:src/threadline/AgentTrustManager.ts |
| src/threadline/AgentTrustManager.ts:1806 | Persisted own via can mask derived pause; already on main and requires otherwise valid Finish. | inherited-security-scope | deferred:docs/specs/paired-agent-recovery.md |
| src/threadline/InboundMessageGate.ts:346 | New typed quarantine rejects ordinary evaluate instead of explicit refusal; real caller catches before passage. | introduced-refusal-contract | fixed:src/threadline/InboundMessageGate.ts |
| src/threadline/AgentTrustManager.ts:1397 | Current invitePausedReason omitted by credential helper; inherited conditional authority-state issue. | inherited-security-scope | fixed:src/threadline/AgentTrustManager.ts |

New findings this round: 4

The earlier two-round stamp was removed when these findings reopened the audit. No final clean sweep or security-scope approval is asserted. The independent eight-primary-finding table identifies two introduced/made-reachable defects and six inherited defects; Identity decides which unresolved inherited findings are prerequisites here versus separate owned fixes. No change of scope silently accepts them.


## Round 4

Search angles: Identity's original review-note requirements, current map exposure and callback/write ordering, complete/fresh fleet results and actual scheduled-save order without a reload; independent review of raw-baseline invariants, first-save control and whole inbound typed-refusal boundary.
Surface delta: The source-of-truth Identity ruling requires two already-reported but previously omitted items in the bounded correction: complete/fresh fleet guidance and protection before any visible grant/callback or scheduled replacement. The implementation now guards those boundaries structurally and keeps explicit reload as the sole adoption path.

| Location | Behavior | Bucket | Disposition |
| --- | --- | --- | --- |
| src/server/routes.ts:24833 | Empty merged results previously offered invitations despite failed/stale/incomplete peers. | required-current-scope | fixed:tests/integration/threadline/pairing-status-unavailable.test.ts |
| src/threadline/AgentTrustManager.ts:1720 | Damage before a dirty flush without reload could be replaced and visible authority could change before detecting it. | required-current-scope | fixed:tests/unit/threadline/trust-profile-read-failure.test.ts |

New findings this round: 2

The two separate High baseline defects remain assigned under Identity's explicit scope ruling, not accepted as safe. The latest final external returned serious issues and triggered the scope decision recorded below. Chief and Identity explicitly ended external rounds; final Identity admission and exact-tree evidence replace a fifth pass. No final zero-new round is invented here.


## Latest Three-Finding Disposition — December3

The completed final external on2b918f25 returned SERIOUS ISSUES. The independent immutable-main comparison established inherited live-link behavior newly relied on by the baseline guarantee, a candidate-induced direct-key credential grant regression under duplicate fingerprint ownership, and newly reachable typed-refusal misclassification. Identity27536d27 ruled all three narrowly in scope and cleared implementation; the two separately assigned High defects remain separate.

Corrected source/test tree4ea937d7 has descriptor-backed no-follow regular-file reads, case-normalized duplicate-owner refusal, and narrow typed rethrow to the existing translator. Independent security review concurs with source/test semantics. RED8c74d8ed produced11intended failures with51controls green; GREEN4ea937d7 passed405tests/15wholefiles. No current typecheck or full-suite pass is claimed. Further external rounds are prohibited; final docs review, Identity admission and normal release gates remain.

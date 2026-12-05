---
approved: true
approved-by: "Identity security review 61b9d7ff, December 3: tested source and docs admitted for normal release processing, conditional on exact packet concurrence, booked typecheck and normal release gates."
title: "Preserve Pairing Authority When Stored Records Cannot Be Trusted"
slug: "paired-agent-recovery"
author: "Echo"
parent-principle: "Verify the State, Not Its Symbol"
eli16-overview: "docs/specs/paired-agent-recovery.eli16.md"
lessons-engaged:
  - "P1/P2/P20/L5: Central current-state guards preserve unknown authority without inferring identity or intent."
  - "P3/P5/L1: Awareness uses the existing registry and update delivery, with no new installed configuration."
  - "P4/P6/L6/L7: Reproduction, three test categories, independent review and full-green release gates remain required."
  - "P8/P25: Complete readable-empty results offer existing invitations; unavailable authority requires explicit authenticated repair and reload."
  - "P21/L15: Existing identity-bound local authority, verified-result replication and owner approval remain unchanged."
  - "P26/L9/L10: Plain-language overview and release fragment explain the benefit and limits."
review-convergence: "2026-12-03T18:30:21.617Z"
review-iterations: 8
review-completed-at: "2026-12-03T18:30:21.617Z"
review-report: "docs/specs/reports/paired-agent-recovery-convergence.md"
related-work-review-sha256: 627ca4576a5555a6e9392a46a3e3046f979176d57ede35a381b249b40f289165
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 5
cheap-to-change-tags: 0
contested-then-cleared: 0
---

# Preserve Pairing Authority When Stored Records Cannot Be Trusted

## Observed problem and scope

The current reader can replace unreadable pairing/trust records with an empty map, after which a save can destroy prior authority and restrictions. The initial source reproduction established that defect; it does not prove the historical cause of missing production pairings. No authentic completed historical record was recovered, and no backup restoration is cleared.

Identity's accepted bounded revision retains the existing preservation corrections and requires current pin/key binding and active credential-pause enforcement, complete/fresh fleet empty guidance, explicit inbound quarantine refusal, and preservation when backing damage precedes a dirty save without reload. The independent comparison found two of eight primary findings introduced/made reachable and six already present behaviorally on main d3504d3f64c72a1f6665b6b5f517d7b4059c3f27. That attribution does not excuse defects this correction touches or depends on.

## Stored authority and write boundaries

Only actual profile-entry ENOENT and audit-entry ENOENT, with no established authority or surviving evidence, permit first-run initialization. Both paths are inspected without following links. Existing profiles must be regular files: open with no-follow and nonblocking flags, verify the same descriptor is regular, and read its bytes through that descriptor. Live and dangling symbolic links, directories and other unsupported entries refuse without replacing the entry or its target. A dangling profile link, present audit or unmeasurable lookup is not pristine state. Other read errors, malformed JSON and invalid structural records latch explicit TrustProfilesUnavailableError before degradation reporting; original bytes and links remain untouched.

The top level and profiles must be non-array objects. Each profile has a string agent, level in untrusted/verified/trusted/autonomous, string source, non-array history object, and allowedOperations/blockedOperations arrays containing only strings. Arbitrary legacy operation strings and missing newer optional metadata remain readable. Nonempty fingerprint strings have one case-normalized owner; duplicate ownership quarantines the whole snapshot without selecting or merging grants. Unique legacy name-keyed records and missing fingerprints remain readable; missing identity binding remains credential-ineligible. Structural parsing is not authentication of grants.

The manager retains the exact raw bytes from the last validated load or successful write. Every guarded map access checks that the backing file still matches that baseline before exposing mutable authority; save checks again before replacement, outside the inherited write-error catch. This detects changed or unreadable disk state before sanctioned visible grants or permission-changing callbacks and before scheduled replacement. A first write validates actual disk absence independently of tentative in-memory profiles. A getter or save never adopts a new disk state. Only explicit validated reload adopts replacement records and clears quarantine. Dirty in-memory history/backfill legitimately differs from unchanged backing bytes and must remain writable.

Timer and shutdown flush consume only the typed quarantine failure safely after it is latched; unrelated failures keep their existing behavior. Explicit mutators encounter the guard before authority changes or callbacks. Ordinary inbound evaluation translates the typed error into a logged/metric block across the whole trust-dependent path, including later reads, while unrelated errors still propagate. The inner credential lookup rethrows only typed quarantine to this existing translator; other credential uncertainty remains fail-closed with its existing reason and counters.

The contract is single-writer. No cross-process compare-and-swap is claimed for a writer racing between validation and replacement. Previously returned raw mutable objects are not revocable capabilities outside manager decisions. Inherited atomic-write/audit failure handling does not establish a general durability or durable-revocation guarantee; this correction must not claim that it does. Fresh validation adds synchronous reads of the small authority file; no stat-only shortcut substitutes for byte equality.

## Current credential authority

A supplied profile object alone never authorizes credentials after reload. Resolve current manager-owned authority by fingerprint, preserve its peer-key binding, and decide from current source/state/level. Require a real acceptable 32-byte Ed25519 pin, a valid protocol fingerprint and computeFingerprint(pin) equal to that fingerprint. An active invitePausedReason denies credential eligibility. A legacy record lacking sufficient binding remains readable but credential-ineligible. Display-name matching, a removed peer or two missing pins cannot create authority. Current unchanged verified peers remain eligible through authentic reload; omission, downgrade, key change and pause must refuse.

Existing outbound encrypted-channel checks and owner send policy remain separate. Pairing does not broaden operation permissions or grant an authority-reset ceremony. Readable-empty stores can use existing owner-approved invitations; irreparable established quarantine is not solved by creating empty permissions or discarding unknown restrictions.

## Status and recovery guidance

Unreadable local authority produces HTTP503/MCP error rather than an empty-list invitation. Manager, HTTP and MCP share guidance: preserve the original file, establish replacement provenance and current grants/revocations through the existing authority process, then reload. A structurally valid backup alone is insufficient. No state reset or restore endpoint is added.

A local readable empty list offers only the existing invitation action. Fleet scope offers that instruction only when every queried response is fresh, complete and empty, with no failed/offline peer or stale result. Missing/non-array pairing data is an incomplete peer result, not proof of emptiness. Existing bounded caches retain their freshness contract; unknown machines outside the resolver's inventory are not claimed measured. No new registry, transport, grant or approval engine is introduced.

## Decision points touched

| Decision | Classification | Basis | Evidence |
| --- | --- | --- | --- |
| Admit stored structural authority | invariant | basis: enumerable-domain | evidence: Genuine no-follow absence differs from malformed, present or unmeasurable data. |
| Expose or replace current manager authority | invariant | basis: irreversible-consequence | evidence: Changed backing bytes can erase restrictions or make stale decisions authoritative. |
| Credential identity eligibility | invariant | basis: enumerable-domain | evidence: Current fingerprint, acceptable bound pin, verification source/state/level and absence of active pause are explicit identity conditions. |
| Offer empty-fleet invitation guidance | invariant | basis: enumerable-domain | evidence: Complete fresh empty results differ from failed, stale or incomplete reads; guidance grants nothing. |
| Approve pairing and final release | invariant | basis: irreversible-consequence | evidence: Existing owner invitation controls and Identity security admission retain their authority. |

## Frontloaded Decisions

1. Preserve unknown authority, refuse its use and require explicit authentic repair/reload; never infer grants from historical names.
2. Keep legacy records readable while requiring current valid peer/key binding and no active pause for credential eligibility.
3. Preserve existing invitation, encrypted-channel and send-policy controls; no historical restoration, Wren phone-flow redesign or reset ceremony.
4. Identity admits the exact final security tree; normal reviewed hooks, complete shared verification and safe merge precede release.
5. Persisted via masking Finish pause and inbound blocked-operation-list omission are separate assigned High defects. Report candidate dependency/worsening; do not silently fold them in or waive them.

## Independent scope and separately tracked baseline defects

Identity assigned the inherited persisted-via/Finish-pause defect and the current inbound blocked-list omission to a separate change. Echo owns that change, Identity reviews, and Chief of Staff assigned the work. It uploads after this pairing fix uploads; spec preparation starts once this candidate freezes for final review, without waiting for release. Effort estimates and a review-ready date are due in the Thursday3December10:00Pacific status. No unapproved fix deadline is invented. The independent source trace is retained in the security-adjudication report and the named private handoff. These are live baseline defects, not repaired features. The external reviewer must still report if this candidate worsens or relies on either. <!-- tracked: Chief0648d2ef and Identity20:54scope, separate trust-defect change -->

## Verification and acceptance

Required unit boundaries include live symbolic links at startup/reload/dirty flush, directory refusal, duplicate normalized fingerprint owners in both insertion orders and case forms, legacy unique/missing identity controls, credential-lookup-only quarantine and non-quarantine reason/counter controls; actual profile/audit absence versus lookup failure/dangling links; malformed schema/operation entries versus valid legacy restrictions; current credential pins and pauses versus legitimate verified peers; retained profiles through corruption and successful omitted/downgraded/key-changed/unchanged repair; changed disk before a visible grant/callback; damage before dirty flush without reload; and typed inbound refusal at initial and later reads while unrelated errors still propagate.

Authenticated HTTP/MCP integration distinguishes unavailable from empty and verifies complete/fresh fleet guidance against unavailable, stale and incomplete peers. Real Threadline initialization and local-relay lifecycle fixtures cover valid invitation persistence, failed startup cleanup, link preservation, live-gate repair and scheduled-save preservation. Existing SAS, invite, replication and credential controls remain required. Positive controls use actual acceptable bound keys rather than placeholders; negative authorization assertions stay intact. The changed stale-manager test must explicitly require unavailability before reload and retain the post-reload trusted positive control. Independent review must assess those semantic fixture changes.

Booked RED/GREEN receipts and exact source/test trees are recorded separately. A passing focused batch is not a full-suite result. The full shared verification line, normal hooks and Identity final admission remain required; no deployment or historical recovery is claimed by tests.

## Constitutional and multi-machine posture

Existing Verify the State, Not Its Symbol, Know Your Principal, Observability, decision-data preservation and independent review obligations cover this correction; no constitutional amendment is proposed. Existing local authority is bound to the machine's identity/handshake. machine-local-justification: physical-credential-locality. Existing verified-result replication and pool aggregation remain gated and unchanged; no private authority backup or credential copying is added. Fleet status must report unavailable/stale results honestly. No installed config/hook/skill migration is needed; awareness uses its existing automatic delivery path.

## Maturation plan

- **test-agent-live:** real AgentServer/local-relay fixtures exercise current pins, preserved damaged authority, repair transitions and complete/fresh status; record actual booked receipts.
- **dev-agent-live:** after the normal update reaches Echo, record the actual version, authenticated status and degradation behavior without damaging live trust data.
- **fleet:** the normal update delivers the preservation correction and awareness entry; no trust grants, synchronization settings or records are migrated.
- **graduation criterion:** focused tiers, full shared verification and release gates pass, then the first updated development-agent observation is recorded in the canonical bug.
- **dark-window:** no new switch or dormant subsystem; revert removes this correction but does not repair damaged records or authorize stale backups.
- **ladder:** not applicable: existing trust-reader and status correction, canonical bug10000002909 owns verification.

## Related work

```related-work-json
{
  "observedAt": "2026-12-03T00:16:03Z",
  "paths": [
    "src/threadline/AgentTrustManager.ts",
    "src/threadline/ThreadlineMCPServer.ts",
    "src/server/routes.ts"
  ],
  "keywords": [
    "pairing",
    "trust profiles",
    "unreadable store"
  ],
  "semanticScope": "Prevent silent destructive trust reset and preserve existing invite guidance",
  "mergedLookbackHours": 336,
  "sources": {
    "open-projects": {
      "locator": "evidence:authenticated-projects-20261203",
      "coverage": "partial",
      "evidence": "Independent reviewer read native projects; One Decision Card owns mobile approval redesign.",
      "limit": "Search is evidence scoped to this narrow trust-load correction; listings are not an exhaustive historical audit.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "one-decision-card",
          "decision": "set-aside",
          "reason": "Separate mobile first-approver and shared decision cards."
        }
      ]
    },
    "open-specs": {
      "locator": "repo:docs/specs",
      "coverage": "partial",
      "evidence": "Read existing secure pairing, invite and paired-send designs.",
      "limit": "Search is evidence scoped to this narrow trust-load correction; listings are not an exhaustive historical audit.",
      "matchCount": 2,
      "matches": [
        {
          "ref": "docs/specs/threadline-paired-send-hotfix.md",
          "decision": "reuse",
          "reason": "Do not widen standing-send eligibility."
        },
        {
          "ref": "docs/specs/a2a-pairing-invite-link.md",
          "decision": "reuse",
          "reason": "Use existing owner-approved invite flow."
        }
      ]
    },
    "open-prs": {
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "coverage": "partial",
      "evidence": "Claim-check paths and keywords; inspected approval-persistence PR #4198.",
      "limit": "Search is evidence scoped to this narrow trust-load correction; listings are not an exhaustive historical audit.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "#4198",
          "decision": "reuse",
          "reason": "Keep its approval persistence, do not introduce another recovery store."
        }
      ]
    },
    "recently-merged-prs": {
      "locator": "https://github.com/JKHeadley/instar/pull/4196",
      "coverage": "partial",
      "evidence": "Confirmed merged send hotfix in current source.",
      "limit": "Search is evidence scoped to this narrow trust-load correction; listings are not an exhaustive historical audit.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "#4196",
          "decision": "reuse",
          "reason": "Preserve send-policy authority unchanged."
        }
      ]
    },
    "project-registry": {
      "locator": "repo:.instar/project-registry.json",
      "coverage": "partial",
      "evidence": "Local registry identifies Echo; independent native-project read identifies One Decision Card.",
      "limit": "Search is evidence scoped to this narrow trust-load correction; listings are not an exhaustive historical audit.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "echo",
          "decision": "reuse",
          "reason": "Build in the fresh source worktree."
        }
      ]
    }
  }
}
```

## Open questions

None.

## Final three-finding design decision

Identity27536d27 cleared this narrow implementation on December3: verified regular-file read/baseline, normalized ownership uniqueness without grant selection, and typed quarantine translation. The independent exact-main table identified a candidate-induced direct-key grant regression in duplicate ownership, new dependence on stable file entries, and a newly reachable typed refusal mismatch. All three remain in this correction. No fifth external review is authorized; Identity final-tree release review and booked exact-tree15-file test gate replace another external round. Implementation approval does not establish test success or release approval.

Narrow related-work precision: core storeFile/trust, standalone invitation and secure-A2A designs were inspected for revocation, credential persistence and pinned identity. The core malformed-store fallback starts empty and is intentionally not reused. Open PR4198 was read through its actual file list and scope: saved signed invitation approvals and lease-bound reconnect, not manager file integrity or duplicate-owner admission. Its shared bootstrap path requires ordinary conflict care. A merged-PR precision query returned no match, not proof of exhaustive coverage. Fresh project/registry API checks timed out; coverage there remains partial and is not represented as complete.

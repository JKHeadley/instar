---
title: "Threadline verified peer send hotfix"
slug: "threadline-paired-send-hotfix"
author: "Engine Feature Optimization"
parent-principle: "Verify the State, Not Its Symbol"
review-convergence: "2026-12-01T21:00:03.026Z"
review-iterations: 5
review-completed-at: "2026-12-01T21:00:03.026Z"
review-report: "docs/specs/reports/threadline-paired-send-hotfix-convergence.md"
related-work-review-sha256: 2253b6d60f1e6a98f8c8b782d6c44229b368606c7e17790309099eb20c1b568e
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 5
cheap-to-change-tags: 0
contested-then-cleared: 0
approved: true
approved-by: "Engine Feature Optimization after independent review and the reviewed standalone and pooled consent boundary"
---

# Threadline verified peer send hotfix

## Problem statement

Trust Journey derives the ordinary Threadline send as a modification with an unknown audience. An authenticated send policy therefore still asks for a card. A verified pairing proves an exact recipient. The approval setting decides whether that sender may act without a new card.

## Proposed design

Use the existing pinned encrypted Threadline transport for explicit standing requests. The local agent’s MCP client authenticates to both HTTP endpoints with the agent bearer through the existing AgentServer middleware. Possessing a recipient fingerprint and thread ID confers no caller authority. An authenticated agent caller supplies the full fingerprint, ordinary text and an explicit existing thread assigned to that peer. The serving ThreadResumeMap supplies the peer assignment from authenticated inbound routing. Use only the local completed mutual verification record with its pairing ID, verification time and pinned identity key. The key must compute to the requested fingerprint. An inherited, paused, revoked, ambiguous, restricted or unverified record cannot qualify. The supported SAS and invite protocols remain the way to establish a qualifying pairing.

Both admission and dispatch check the current Threadline modify level and its durable matching owner-proof consumption. A plain config field or a bearer-only narrowing cannot authorize a standing send. An owner can confirm the existing log level through the standard Trust Journey approval route. The server card states that the approval covers verified peers the owner pairs now or later, in their existing threads. The confirmation binds that disclosure scope in its proof digest. Generic proofs recorded before upgrade do not match it. The confirmation applies to the service policy on that agent. The route is available after upgrade for a standalone agent. A pool is denied by default. A pooled sender needs a second, distinct Trust Journey record for `threadline-pooled-standing.modify` at `log`. The server card tells the owner that an isolated former holder could send against old permission after a pairing revocation or policy narrowing. Both receipts are checked at dispatch. A lease renewal does not prove the local copy has already seen the latest pairing or policy update. The owner can turn pooled standing sends off by narrowing the pooled setting. An operator can set the local startup switch to 0 and restart to pause the path and discard admissions. Restarting with the switch cleared uses the same unrevoked scoped approval if it still matches the current policy. An owner can revoke it by lowering the policy. The local agent may address only qualifying paired peers through the standing path.

Threads without a verified assignment are refused. This path refuses warm-bound threads, enforced negotiator mode and any active status-only revival because caller session names have no authenticated provenance. A new conversation starts through the ordinary approval path.

The successful evaluation creates a one-use record in the serving process. This pilot expires the record after thirty seconds to remove unfinished entries soon after they stop being useful. A separate maximum of 256 outstanding admissions bounds memory. Expiry allows an immediate fresh evaluation against the same owner policy, without another owner card. It binds the message and exact thread options to the fingerprint, pinned key digest, pairing ID, current policy revision and serving lease epoch. After the route’s asynchronous checks complete, dispatch rereads the thread assignment, warm state, negotiator posture, active status-only revival, pairing, policy and lease. It consumes the record and calls the encrypted socket submission synchronously in the same event-loop turn. A local holder transition before dispatch refuses the earlier epoch, as the changed and lost lease fixtures show. The relay carries no lease epoch and supplies no distributed fence. For a pooled agent, the existing LeaseCoordinator also requires a confirmed monotonic renewal within the lease TTL and fences on higher observed epochs. A pool stays on the ordinary approval path unless the owner separately approves the stale-authority risk. A pool requires a live coordinator and any positive pool signal prevents standalone classification, even with a partial registry. Missing or contradictory topology refuses standing dispatch. The relay does not independently fence stale holders. Relay epoch fencing has its own tracked action, ACT-1701. Secret-bearing text, unsupported options and ordinary hard restrictions are refused. A recognized standing request never falls through to the ordinary route. Ordinary sends retain their effect derivation and their existing approval policy. The same-level owner proof requirement for Threadline is active while the emergency switch is clear. The client already reports an ambiguous transport response as unknown and makes no automatic retry.

## Decision points touched

| Decision | Classification | Basis | Evidence |
| --- | --- | --- | --- |
| Verify recipient | invariant | basis: enumerable-domain | evidence: Exact fingerprint, computed pinned key and current completed pairing agree. |
| Verify policy | invariant | basis: irreversible-consequence | evidence: Matching authenticated owner record, no hard restriction, and current serving lease. |
| Bind dispatch | invariant | basis: irreversible-consequence | evidence: The exact action and existing peer-bound thread match the one-use admission. No affinity fallback. |
| Report status | invariant | basis: enumerable-domain | evidence: Record local submission and its fingerprint, pairing ID and message ID. Relay acceptance or receipt requires separate evidence. |
| Activate | invariant | basis: irreversible-consequence | evidence: Standalone default after upgrade. A pool needs a separate disclosed owner decision. Withhold on a warm or guarded thread, on a status-only revival, or if a configured pool lacks a serving lease. |

## Frontloaded Decisions

1. The existing owner policy remains authoritative for whether to ask.
2. Only full fingerprints and locally verified pairing records qualify.
3. Only ordinary text on the explicitly identified and authenticated existing thread uses pinned dispatch.
4. Ordinary approval, unknown recipient behavior and credential-share restrictions stay in force.
5. Release through the guarded package workflow and attend the first update. Setting the machine-local startup switch to 0 and restarting removes the temporary path, clears outstanding admissions and preserves pairing and owner policy records.

## Multi-machine posture

Confirmed standalone installations get the default. Pools require the separate risk decision. The emergency off switch and outstanding admissions are machine-local. A standing request needs the serving lease at both gates. A configured pool without its coordinator stays closed. A genuinely standalone installation uses its own process as the holder. A process restart or change of lease requires a fresh evaluation. The existing pairing records and governed decisions retain their existing replication and ownership rules. No new durable data shape or migration is introduced.

## Verification

On the reviewed implementation tree, run focused unit and HTTP tests for current pairings, unknown and changed peers, exact owner proof, later policy restrictions, single use and transport logging. Run the production type check. Before the attended test, inspect each serving agent's authenticated pairing and policy and establish the exact peer-bound thread through the ordinary approval path. Attend the first update and choose a sender with proven standalone topology or a recorded pooled risk decision. The incident budget reserves one operator and one release observer for this pilot. Send supervised ordinary text in both directions using the established thread when it qualifies. A reply requiring an inbound message ID or a warm session uses the ordinary approval path. At least one direction must use the standing path on the canary. Match its local message ID to the intended peer’s authenticated inbound record on the exact thread. Confirm the return trip with an authenticated inbound record and record the path used, which may be ordinary approval. Check refusal of an unknown peer and complete a disable-and-restart check. Identity and Throughput review the attended result before recommending any pooled activation. The public release reaches all updated installations. The release owner observes Echo first and can publish a higher patch that turns the route off. Local submission alone is insufficient.

## Maturation plan

- **test-agent-live:** exercise the enabled HTTP path, revoked peer and restart on an isolated AgentServer fixture, then complete the attended fixed-machine send and receipt checks.
- **dev-agent-live:** observe the first Studio update and read the topology, pairing and both governed decisions before a pooled pilot.
- **fleet:** standalone installations default on after upgrade. Pool use requires exact owner risk acceptance and the current serving lease.
- **graduation criterion:** match at least one standing message ID to a receiver record, verify the return receipt, prove unknown peer refusal and verify disablement after restart.
- **dark-window:** the ordinary path remains available during verification. A standing request needs the verified peer, existing thread and owner decision, plus separate risk acceptance for a pool.
- **ladder:** not applicable: attended incident release with owner pool switch.

## Related work

```related-work-json
{
  "observedAt": "2026-12-01T20:08:37Z",
  "paths": [
    "src/threadline",
    "src/core/trustJourney",
    "src/server/routes.ts"
  ],
  "keywords": [
    "Threadline pairing",
    "pinned peer send",
    "Trust Journey",
    "owner approval"
  ],
  "semanticScope": "Temporary standing sends to exact verified paired recipients under an existing recorded owner policy",
  "mergedLookbackHours": 336,
  "sources": {
    "open-projects": {
      "locator": "evidence:threadline-hotfix-december-1",
      "coverage": "checked",
      "evidence": "Checked the open project API and independent design owner handoff.",
      "matchCount": 2,
      "matches": [
        {
          "ref": "Engine Feature Optimization",
          "decision": "extend",
          "reason": "Coordinates the temporary incident repair."
        },
        {
          "ref": "Identity and Security",
          "decision": "reuse",
          "reason": "Holds the verified pairing boundary and supplies the pinned candidate review."
        }
      ]
    },
    "open-specs": {
      "locator": "repo:docs/specs/secure-a2a-verified-pairing.md",
      "coverage": "checked",
      "evidence": "Compared the verification and invite designs, plus the ongoing pinned-dispatch candidate named by Identity.",
      "matchCount": 3,
      "matches": [
        {
          "ref": "secure-a2a-verified-pairing",
          "decision": "reuse",
          "reason": "Use the durable mutual verification record."
        },
        {
          "ref": "a2a-pairing-invite-link",
          "decision": "reuse",
          "reason": "Pairing still uses the installed owner authorization flow."
        },
        {
          "ref": "e6b4c453c2733e526a74344188129dbd617327a1",
          "decision": "extend",
          "reason": "Identity reviewed the pinned dispatch prototype. Reuse its exact action, key and lease checks. The prototype had an injected grant lookup and no production authority source. This hotfix supplies Trust Journey consent and production rollout, plus explicit authenticated thread assignment."
        }
      ]
    },
    "open-prs": {
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "coverage": "partial",
      "evidence": "Queried open pull requests for Threadline pairing and then verified audience, recipient-bound dispatch, standing sends and pinned dispatch. Two additional queries found no additional open match. The second additional query searched authenticated thread assignment by conversation ownership and session routing terms. A third checked one-use authorization tickets, reservations and capabilities and found no indexed match.",
      "matchCount": 1,
      "matches": [
        {
          "ref": "#3615",
          "decision": "set-aside",
          "reason": "Public exposure approval is a separate route with no role in peer sends."
        }
      ],
      "limit": "Search depends on indexed terms. Identity supplied the exact unpublished candidate after the initial query."
    },
    "recently-merged-prs": {
      "locator": "https://github.com/JKHeadley/instar/pull/3301",
      "coverage": "checked",
      "evidence": "Checked fourteen days of main history for the trust runtime and pairing manager, and searched subjects by verified audience, recipient-bound dispatch, standing sends and pinned dispatch.",
      "matchCount": 3,
      "matches": [
        {
          "ref": "#3301",
          "decision": "reuse",
          "reason": "Keep the established owner consent surface."
        },
        {
          "ref": "#3403",
          "decision": "reuse",
          "reason": "Accept no replayed or forwarded claim of an owner decision."
        },
        {
          "ref": "#3979",
          "decision": "reuse",
          "reason": "Use the existing same-level governed approval mechanism."
        }
      ]
    },
    "project-registry": {
      "locator": "evidence:instar-projects-december-1",
      "coverage": "checked",
      "evidence": "Queried the native projects list and checked the incident and Identity ownership handoff.",
      "matchCount": 2,
      "matches": [
        {
          "ref": "engine-optimization",
          "decision": "reuse",
          "reason": "Keep incident coordination with the engine project."
        },
        {
          "ref": "identity-security-levels",
          "decision": "reuse",
          "reason": "Keep review of identity and authorization with the verified-pairing owner."
        }
      ]
    }
  }
}
```

## Open questions

*(none)*

---
approved: true
approved-by: "Echo, after reading the independent convergence report; no constitution or protected-list change"
title: "Engine controls find their existing authorization across machines"
slug: cross-machine-engine-token-write
parent-principle: Cross-Machine Coherence
eli16-overview: docs/specs/cross-machine-engine-token-write.eli16.md
review-convergence: "2026-12-03T00:36:03.253Z"
review-iterations: 3
review-completed-at: "2026-12-03T00:36:03.253Z"
review-report: "docs/specs/reports/cross-machine-engine-token-write-convergence.md"
related-work-review-sha256: b706476c637478b9b8b786a78264bb695ce48ed220bd90583a3b3513cf715d86
cross-model-review: "degraded-all-rounds"
cross-model-review-reason: "CLI timed out; three independent in-session reviewers assessed complete sources and design"
---

# Engine controls find their existing authorization across machines

## Outcome and observed failure
An existing API engine change must work on the execution machine when a different reachable machine of the same agent holds the verified operator record. Echo Bugs topic 10000002907 reports that only the record-holder can switch. The supplied local JSONL query has no rows; the report and overseer intake establish the symptom. Independent source traces show TopicProfileWriteSurface.authorize checks only the local boundOperator, then stamps token writes api-token. The original spec deliberately requires verified binding existence, not equality between the token holder and that bound person's identity.

## Simplest robust route
simplestRobustRoute: Preserve the existing API predicate (a verified binding exists), and allow the execution machine to ask its authenticated registered peers for that exact local-store fact for the current token operation. Return a signed, request-bound boolean; never return or install a verified human identity. No new identity store, replication, standing grant or background process. A cheaper known-topic/unconfined fallback was independently rejected because asynchronous team replication makes absence unsafe evidence of ownership. This read prevents that named failure without importing a second access policy.

## Decision points touched
- invariant; basis: enumerable-domain; evidence: existing token predicate and exact cryptographic protocol fields; Local verified bindings retain existing behavior for API and platform-authenticated principals.
- invariant; basis: enumerable-domain; evidence: existing token predicate and exact cryptographic protocol fields; Only a numeric Telegram token write missing its local verified binding can call the optional remote binding check. No callback means the original refusal. App/Slack domain rules remain unchanged.
- invariant; basis: enumerable-domain; evidence: existing token predicate and exact cryptographic protocol fields; The operation-scoped helper refuses if the local store is unavailable/unreadable or has any raw unverified binding. Its readability signal is the existing everVerifiedOperatorUids null result. It asks active, unrevoked registered peers through the existing mesh RPC transport, once per token mutation; there is no retry loop, cache or bearer-token fallback.
- invariant; basis: enumerable-domain; evidence: existing token predicate and exact cryptographic protocol fields; New mesh verb topic-profile-token-check carries topicKey, the wire Telegram conversation scope (chatId and threadId resolved through the existing topic-space codec, including secondary issues groups), and a random challenge. The handler computes its own scope for that key and refuses a mismatch or missing configuration. The signed mesh envelope authenticates the requesting machine and replay/recipient binding. The handler reads only the real local TopicOperatorStore.getOperator and signs a domain-separated payload containing requester (from authenticated envelope), responder, exact topic and wire scope, challenge and boolean with its existing machine key. The transport's ordinary response is not signed by itself, so the payload signature is mandatory.
- invariant; basis: enumerable-domain; evidence: existing token predicate and exact cryptographic protocol fields; The requester verifies the response signature against the currently active peer key and matches requester/responder/topic/challenge before accepting literal present:true. Unsupported peers, errors, invalid signatures, wrong recipient/topic/chat/thread/challenge, replicas and assertions cannot authorize. The read adds no operator-attributed authority. New verb is classified authority for minimum-build fencing because its signed result can admit a write, despite the handler itself being read-only.
- invariant; basis: enumerable-domain; evidence: existing token predicate and exact cryptographic protocol fields; The RPC deadline reuses the existing 5-second bounded mesh read. Fanout is one request per active peer, with fresh challenge for this operation. No timeout/unknown becomes permission; positive authenticated evidence from one authoritative store satisfies the same existence rule as a local verified binding. Conflicting person IDs are irrelevant to a token principal under the existing rule, not merged into a person.
- invariant; basis: enumerable-domain; evidence: existing token predicate and exact cryptographic protocol fields; All four token mutation methods (apply, undo, clear, reapply) use the common asynchronous authorize. After the read, the helper rechecks local readability/raw binding and peer registration. Existing async mutation/commit behavior and lifecycle ownership are retained; the result is a request-local readiness observation, not durable or revocable human authorization. No claim of atomic global identity or team state is made.
- invariant; basis: enumerable-domain; evidence: existing token predicate and exact cryptographic protocol fields; Audit/disclosure stays api-token, body-supplied attribution stays ignored, and platform-principal / cross-topic owner-confirmation paths cannot use this boolean. They still need their own authenticated identity and existing checks.

## Multi-machine posture
Proxied-on-read: the new topic-profile-token-check mesh request reads another same-agent machine's own verified binding existence and returns only a request-bound boolean. No operator data is replicated or materialized into identity. The actual profile and restart remain on the execution machine through existing ownership/orchestration admission. A single machine uses its existing local verified binding without a peer dependency. If the only record-holder is unreachable, missing or too old to serve the new verb, the token change refuses honestly and changes nothing. It never asks the user to manufacture a fresh record as a remedy. Existing pins and transfer paths keep their existing format and owners. No new status/health/capabilities answer, user URL or recurring notice.

## Team posture
This preserves the existing token-trust rule, which admits an API write when its authoritative store has a verified binding irrespective of the person's uid. It does not infer owner status from missing team rows. Registered same-agent machines alone can ask the boolean; the result names no person, grants no team access, and the existing member/guest route authentication and profile validation are unchanged. A member/guest API request does not gain a bearer token from this path. Raw assertions never count; operator-attributed and cross-conversation confirmation requests cannot consume it. Tests must include role/authentication negatives rather than infer safety from a field being present.

## Constitutional findings for independent assessment
Prepared findings: (1) Rules31/113 require the engine control to survive the machine boundary; check actual execution placement and unavailable record-holder behavior. (2) Rules28/89 and purpose standing require that a signed fact does not become human identity, approval or a new grant; check exact old predicate and honest api-token attribution. (3) Rule123 and least revelation require actual same-agent requester authentication and no ownership inference from lagging team state. (4) Rule116 requires comparing the extra verb/signature to existing transport guarantees; the signature prevents unsigned response injection on LAN. (5) Rules34/62/70 require evidence through actual engine-control HTTP surface and installed composition, not a no-op bundle.
The all-tier advisory helper in PR3383 is not on current main, so its advisory is unavailable rather than clean. The live conformance endpoint's separate report is retained with its legacy-source limitation; independent reviewers receive the complete current governing purpose then rules from protected upstream e575f8232881dbb8f22cb65321413f154203ec91 and must assess the actual diff. No constitutional/protected files change; ordinary engineering approval is agent-owned.

## Acceptance and tests
Unit: real local TopicOperatorStore fixtures on two machines, verified vs asserted/malformed records; real Ed25519 signatures, topic/requester/responder/challenge substitution, distinct primary forums and issues-group mappings, replay across operations, revoked keys, no peers and network/old-peer failures. Exercise all common mutation methods and preserve operator-principal refusals.
Integration: real signed mesh client/dispatcher over HTTP and profile endpoint composition; an affirmative source-only record allows target durable pin, api-token attribution and real restart port. Invalid intent/auth and fake attestations refuse.
E2E: two AgentServer stores with verified binding only on A, real signed request/response through registered mesh handler, token engine change to B, B durable pin and existing restart invocation; B still has no operator binding. Same exercise with A unavailable refuses. Use inert fixture users and isolated state only. Production wiring integrity must verify actual handler/read callback/key lookup, not only a constructed mock. Run build, required lint and complete test:all. Final evidence distinguishes merged code, fixture live HTTP and production rollout; no claim of a production switch without observed production use.

## Rollback and migration
Revert code and ship patch. No new persistent identity, profile schema or installed configuration; no data repair. Old peers refuse unsupported verb, never a weaker transport fallback. One awareness file explains existing API control and its reachability limitation through the ordinary generated installation path.

## Maturation plan

- **test-agent-live:** two isolated AgentServer machines and real signed mesh proof before merge.
- **dev-agent-live:** existing engine-control route uses the correction after update; no identity state is changed.
- **fleet:** default-on correction preserving the existing predicate, via normal release.
- **graduation criterion:** all three test tiers and independent final implementation review pass.
- **dark-window:** none; this fixes existing engine control, not a dark capability.
- **ladder:** not-applicable (correction with no switched-off capability)

## Questions for the operator
None. The existing API predicate is retained and its evidence is read across machines, rather than widening the role or changing constitutional policy.

## Related work

```related-work-json
{
  "observedAt": "2026-12-03T00:21:41Z",
  "paths": [
    "src/core/topicProfileWriteSurface.ts",
    "src/core/conversationKeys.ts",
    "src/commands/server.ts"
  ],
  "keywords": [
    "engine switch",
    "operator binding"
  ],
  "semanticScope": "Token profile authorization via remote authoritative binding existence",
  "mergedLookbackHours": 168,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "locator": "evidence:.instar/state/build/projects.json",
      "evidence": "Live GET /projects read; identity and engine work inspected.",
      "matches": [
        {
          "ref": "owner-identity work",
          "decision": "set-aside",
          "reason": "No portable verified principal is required for token-attributed controls."
        }
      ],
      "matchCount": 1
    },
    "open-specs": {
      "coverage": "checked",
      "locator": "repo:docs/specs/",
      "evidence": "claim-check plus identity-security, TOPIC-PROFILE and session-swap sources read.",
      "matches": [
        {
          "ref": "docs/specs/TOPIC-PROFILE-SPEC.md",
          "decision": "extend",
          "reason": "Preserve verified-binding existence across an authenticated machine boundary; preserve platform-principal requirements."
        },
        {
          "ref": "docs/specs/session-swap-any-conversation.md",
          "decision": "extend",
          "reason": "Reuse existing API/mobile routes and execution-owner profile mutation."
        },
        {
          "ref": "docs/specs/identity-security-creation-provenance.md",
          "decision": "reuse",
          "reason": "Keep cross-topic human confirmation separate from token readiness; no ownership inference from missing domain data."
        }
      ],
      "matchCount": 3
    },
    "open-prs": {
      "coverage": "checked",
      "locator": "evidence:.instar/state/build/related-claims.txt",
      "evidence": "claim-check 7-day query and open PR title search.",
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4209",
          "decision": "set-aside",
          "reason": "Framework onboarding changes another layer; retain its enum/model work and keep this authorization delta narrow."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3383",
          "decision": "set-aside",
          "reason": "Unmerged constitutional helper is unavailable; direct complete-source independent review supplies assessment."
        }
      ],
      "matchCount": 2
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "locator": "evidence:.instar/state/build/related-claims.txt",
      "evidence": "claim-check merged lookback 7 days found no overlapping merged path changes.",
      "matches": [],
      "matchCount": 0
    },
    "project-registry": {
      "coverage": "partial",
      "locator": "evidence:/Users/dabombstudio/.instar/agents/echo/.instar/project-registry.json",
      "evidence": "Read local registry; only echo primary checkout recorded.",
      "matches": [],
      "matchCount": 0,
      "limit": "Local registry only; live /project-registry returned 404, native projects were read separately."
    }
  }
}
```

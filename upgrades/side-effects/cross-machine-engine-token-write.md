# Side-Effects Review — Engine control authorization across machines

**Version / slug:** cross-machine-engine-token-write
**Date:** 2026-12-02
**Author:** Echo
**Second-pass reviewer:** /root/independent_review and /root/design_review
**Change class:** Change class: correction — corrects: observed: Echo Bugs 10000002907 and the red missing-local-record regression — surface: an existing API engine change can find its verified operator record on a reachable registered machine

## Summary of the change
Tier 2, because an authorization evidence boundary crosses machines. The exact existing token predicate (a verified binding exists) stays intact; a fresh signed, namespace-scoped boolean may satisfy it remotely. No human identity or grant is imported. Runtime touches the shared surface, mesh union/RBAC/fence, a small signed-read helper, Telegram scope resolution and production composition. Three focused design passes were needed to reject unsafe local-domain inference and bind the exact forum/thread. The tested candidate contains 19 files, 830 additions and 8 deletions; much of this is review evidence and regression coverage. Three design passes are proportionate to this Tier-2 security boundary. One normal-hook commit completed (43b1e29b). Its dry push stopped on the spec ladder-exemption spelling; no remote branch was published. The follow-up corrects that one spec line and refreshes evidence only. Four named pre-push rule files passed 291/291 on a fresh M5 checkout with two workers at nice 10. No second commit attempt has been made.

## Decision-point inventory
- Token binding-existence gate — modified only for missing-local-binding numeric Telegram token requests. Four mutations await one shared authority.
- Mesh sender/recipient/replay validation — existing authority passed through, registered same-agent peers only.
- Response authenticity — added exact crypto validation of source/current key, requester, responder, topic, forum/thread and random per-call challenge; no cached permission.
- Minimum-build fence — new verb classified authority because the answer may admit a token mutation.
- Person principal, cross-topic confirmation, profile field validation, mutation/respawn ownership — passed through unchanged.

## 1. Over-block
A local raw assertion or unreadable store refuses remote fallback, preserving uncertainty rather than stepping around it. Old, offline, revoked or misconfigured record-holders cannot provide an affirmative answer. A reachable authoritative record can satisfy a request despite other peers being offline or negative. No new timing/rate policy is invented: the existing mesh read deadline bounds this one operation. Single-machine local verified writes never need a peer.

## 2. Under-block
The shared API token remains trusted server authority. This change does not claim to protect against an agent machine whose signing key and real authoritative store are compromised; such a machine can already issue API actions. An API write is never proof the human approved it. Existing local readiness has ordinary read-to-write timing, and remote readiness has the same operation semantics, not a new global revocable human capability. No identity permission survives the request.

## 3. Level-of-abstraction fit
The operation-scoped binding fact belongs beside the profile-write authority. The source reads the actual TopicOperatorStore, never its advisory replica. A pure existence predicate is sufficient because the existing token rule does not compare principal uid to the record. Local owner-domain inference was rejected: team replication can lag, so missing confinement cannot prove ownership. One authenticated read avoids creating an identity replication or team-policy system.

## 4. Signal vs authority compliance
Required reference: [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md).
This is exact enforcement of recorded authenticated state and cryptographic protocol, not an interpretation of messages. The API token remains the existing authority; a read-only signed observation satisfies its pre-existing readiness predicate. No heuristic, keyword detector or new meaning-based blocker is added. A false or unknown observation never becomes permission.

## 4b. Judgment-point check
No new static heuristic at a competing-signals decision point. Person identities are not merged or ranked; the predicate is existential, as it was locally. Request and signature fields are exact protocol invariants, and the existing five-second transport deadline is an operational timeout rather than an authority expiry policy.

## 5. Interactions
Shadowing: local verified writes retain the fast path; unverified local raw bindings prevent fallback. App/Slack token policy and cross-topic human confirmation do not consume the boolean. Double-fire: remote handlers read and sign only; only the original surface writes/discloses/restarts. Races: after the asynchronous read, namespace, local absence/readability and active peer key are rechecked; no global identity lease is claimed. Promise.any ignores false/failed peers and accepts a verified positive without waiting for an offline peer. Feedback loops: none; no scheduler, retry loop, state cache or automatic notice source added.

## 6. External surfaces
The existing HTTP route returns success on another execution machine when its record-holder can answer. Failure remains a visible refusal with no settings write and no demand that the person speak again. Audit remains api-token even with body-supplied updatedBy. Same-agent mesh receives a new bounded verb; old peers cannot serve it and do not trigger a bearer fallback. No new person-facing screen, endpoint or action; existing phone/dashboard controls use the same profile write route.

## 6b. Operator-surface quality
No visual operator surface changed. The existing engine dropdowns and controls remain the entry point; the backend no longer unnecessarily requires a first message on each machine.

## 6c. Delight the user
Screenshots: no visible change — backend authorization evidence is read across machines; no screen layout, styling, controls or primary content moved.

## 7. Multi-machine posture
Proxied-on-read through topic-profile-token-check: source signs its own verified-binding existence for the exact wire conversation (including issues-group mapping), requester, responder and fresh challenge. The requester verifies with an active, unrevoked registered peer key. No PII or principal binding is replicated. Existing profile transfer and execution-owner lifecycle retain their roles. User notice: only the existing one disclosure; read-only peers never notify. No new durable state, URL, status, health or capabilities answer. If the only record-holder is unreachable, no permission is inferred.

## 8. Rollback cost
Revert and ship patch. No new persistent state/schema/config, identity repair or migration. Existing profile writes remain in their normal format and undo works. Old peers refuse the unsupported verb; rollback restores local-only readiness.

## Team posture
The existing token is server authority and already accepts any verified local binding independent of its uid. Reading the same exact predicate remotely creates no team grant or owner inference. The signed answer reveals only one bit to registered same-agent peers, never a name or uid. Member/guest HTTP bodies cannot replace API authentication. Operator-attributed and cross-conversation human confirmations retain their own verified identities.

## Simplest robust route
simplestRobustRoute: preserve the existing predicate, read it from the authoritative machine for this request, and keep execution on the conversation machine. Extra response signing prevents a concrete unsigned-response substitution failure on LAN. There is no existing signed response envelope to reuse. Local-owner inference was cheaper but failed independent team-safety review; full portable identity would add unnecessary authority and state.

## Constitutional assessment
Complete governing purpose and rule book from protected JKHeadley/instar-2 main e575f8232881dbb8f22cb65321413f154203ec91 were read in that order by the author and independent reviewers. Retained 1.x registry is subordinate. The unmerged PR3383 all-tier helper is unavailable, separately from substantive independent assessment. Design findings and dispositions are in docs/specs/reports/cross-machine-engine-token-write-convergence.md. Rules28/89: token attribution and no identity fabrication; 31/113: scoped cross-machine reach; 123/least revelation: no inference from stale team absence, authenticated same-agent boolean; 116: simplest robust route; 34/62/70: implementation evidence must distinguish HTTP fixture proof from a launched production engine. No constitution/protected file changes and no operator-only policy question identified.

## Conclusion
The five booked focused files pass on the M5 (89 unit, 1 integration, 3 lifecycle, zero failures). Independent code/artifact reviews concur; final tested-tree confirmation and normal commit/push gates remain required. No production rollout or live engine launch is claimed from the restart callback fixture.

## Second-pass review
Reviewers /root/independent_review and /root/design_review independently concurred with actual code and artifact against complete governing sources. Integration review found missing primary-chat validation; the repair and negative regression were inspected and accepted. The reviewer also caught a constructor-rejection assertion, repaired before the booked test. Security review required mixed-peer and in-flight namespace evidence, now present. Final tested-tree confirmation follows below when issued.

## Evidence pointers
- Red reproducer: .instar/state/build/red-surface.log — 2 failed, 40 passed, original no-bound-operator refusal before the fix.
- Source compile: .instar/state/build/typecheck.log — clean before final test booking.
- Focused test source/evidence tree: e7c4140c4814d60ddb5a52568562858638d7241e on both Studio and fresh M5 checkout, exact staged file-list comparison passed.
- Booked M5 logs: .instar/state/build/booked-unit-v2.log (89/89, three files), booked-integration-v2.log (1/1), booked-e2e-v2.log (3/3). All five focused files passed, no failures/unhandled errors. Original lifecycle invocation exposed a fixture missing frameworkDefaultModels; repaired the fixture, then reran all five as Studio Turns required. No production source changed after the first booked invocation.
- Studio Turns booking: M5, two workers, approved script, released after success. No direct Studio test execution after its instruction.
- Full verification: pending post-push test line, per Studio coordination instruction; no direct Studio full suite. This is not yet a full-suite success claim.

## Class-Closure Declaration (display-only mirror)
No agent-authored-artifact defect — not applicable. This repairs runtime cross-machine authorization readiness, without adding/modifying a self-triggered controller.

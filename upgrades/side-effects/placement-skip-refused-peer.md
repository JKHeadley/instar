# Side-Effects Review — placement skips a peer that refuses this machine's calls

**Version / slug:** `placement-skip-refused-peer`
**Date:** `2026-12-11`
**Author:** `Echo Bugs builder helper (echo)`
**Second-pass reviewer:** see the Second-pass review section

**Change class:** correction — corrects: placement kept choosing a peer that refuses this machine's credentials, and nobody was told — surface: pool peer dial (poolPeerFetch), placement preview and placed helper start, agent session placement

## Summary of the change

Named harm: on 11 Dec Mama PC answered 403 "Invalid auth token" to the pool accounts read (07:31, 07:50) and a placed standard-work spawn came back 502 target-refused (07:34), while GET /pool showed it live and idle and GET /pool/placement/preview kept choosing it. Every start placed there failed, silently.

- New `src/core/peerAuthRefusals.ts`: an in-memory registry (at most 64 peers, oldest dropped, nothing persisted) of each peer's last authenticated-call outcome, `isAuthRefusal(status, body)`, and an alert sink that reports through `DegradationReporter` (feature `Pool.peerAuthRefused.<machineId>`) and resolves through `resolveFeature`.
- `src/server/poolPeerFetch.ts` (the one place pool calls dial a peer; the heavy-work spawn dials through it, and so do the /subscription-pool reads): after a real, non-edge reply to a request carrying a Bearer header, a 2xx clears the peer's refusal; a 401, or a 403 whose body is `Invalid auth token` or `agent_id_mismatch`, marks it refused. The body is read from a clone, only for 401/403. Recording never throws and never changes the returned Response.
- `src/core/heavyWorkPlacement.ts` `previewPlacement`: refused non-self peers are left out of the decision; their row is `eligible: false` with why "refuses this machine's calls: its last authenticated call was refused (403) at <ISO time>". Drives both GET /pool/placement/preview and POST /pool/heavy-work/spawn.
- `src/core/agentSessionPlacement.ts` `decideAgentSessionPlacement`: a refused peer is ineligible with reason `refuses-this-machine-calls`.

## Decision-point inventory

- Whether a peer is a placement candidate: now also false while its last authenticated call was an auth refusal.
- Whether an alert is raised: only on the transition from not refused to refused, per peer; resolved on the transition back.

## 1. Over-block

A peer is skipped from its first auth refusal until a 2xx authenticated call to it. If nothing else dials that peer with credentials, it stays skipped until one does (pool reads run often, so recovery is normally seen within minutes) or until this server restarts. A 401 for a reason other than this machine's credentials (for example an expired dashboard session forwarded as the bearer) would also count; pool dials carry this machine's own token, so this should not arise.

## 2. Under-block

Only calls through poolPeerFetch are seen. A peer call made with a raw fetch elsewhere does not record a refusal. Placement paths other than the preview, placed helper start and agent session placement (for example topic placement through other PlacementExecutor callers) do not read the registry. A 403 without a readable JSON body is not counted.

## 3. Level of abstraction

The record sits at the single dial helper so every authenticated pool call feeds it without touching call sites; placement reads it where capacities are turned into candidates.

## 4. Signal vs authority

The registry is a signal fed by real replies. It narrows placement candidates (a soft routing choice, never a block on a user action), and the alert is observational.

## 5. Interactions

DegradationReporter: one report per refused peer; resolveFeature on recovery so the health badge clears. Rope health recording is unchanged (a 403 is still a working rope). heavyReservations and the PlacementExecutor policy are unchanged.

## 6. External surfaces

GET /pool/placement/preview rows can now carry the new why text and `eligible: false` for an online peer; POST /pool/heavy-work/spawn picks another machine or answers 409 heavy-work-no-machine instead of 502 target-refused; one degradation alert per refusing peer.

## 7. Multi-machine posture

Machine-local by design: each machine records the refusals it sees on its own calls, because credential trust is per pair of machines.

## 8. Rollback cost

One revert. No state on disk; an open degradation event from before the revert stays until it ages out of the health window.

## Second-pass review

**Reviewer:** independent non-author reviewer subagent (fresh context, did not write the change), 2026-12-11 ~08:02 PT. Verdict: CONCUR.

Non-holding notes from the review, accepted as-is:
- If this machine rotates its own token while running, callers that copied the old token at start-up and callers that read it live can disagree until peers learn the new token, so a peer may flip between refused and accepted about every 5 minutes. That produces repeated degradation records and placement toggling, not a user flood (user alerts are rate-limited per feature and off by default).
- The refusal record lives in memory while the degradation event is on disk. After a restart, a peer fixed before its next refusal leaves the old event open until it ages out of the health window. This is a stale health badge, not wrong placement.
- On a 401 or 403 the recorder awaits a clone of the body. A middlebox that sends a 401/403 and then stalls the body would delay a caller that passed no abort signal. The auth middleware's bodies are tiny JSON, so this is unlikely.

Tests a screen should run: tests/unit/placement-skip-refused-peer.test.ts, tests/unit/heavy-work-placement.test.ts, tests/unit/agent-session-placement.test.ts, tests/unit/pool-peer-fetch-fallthrough.test.ts, tests/unit/pool-rope-health-feedback.test.ts, tests/unit/placement-resource-aware.test.ts.

# Side-Effects Review — gate: own-session Threadline sends, and setup-state asks that no device can show

**Version / slug:** `gate-same-agent-threadline-and-setup-asks`
**Date:** `2026-12-08`
**Author:** `Echo (Echo Bugs)`
**Second-pass reviewer:** `independent subagent; Identity at the exact tree; Gap Fixes correctness read (Chief 546e7628)`

## Summary of the change

- **Bug A (CMT-3280).** New `src/core/sameAgentThreadlineSend.ts`: `sameAgentThreadlineTarget()` says whether a Threadline send (`mcp__threadline__threadline_send` / `threadline_send`) names one of this agent's own LIVE sessions, matched against the server's running-session list: a bare target matches only a tmux session name (which carries this agent's prefix); the display name matches only in the qualified form `<agentName>/<session>`, where the prefix must equal this agent's name exactly. Only Threadline sends read the session list. `sameAgentThreadlineRefusal()` writes the plain reason. In `POST /operations/evaluate` (`src/server/routes.ts`) the check runs before the trust-journey admission and the standing-send branch: a match returns `action: 'block'` with the reason naming `POST /messages/send` to that session (and `to.machine`), plus `sameAgentSession`. Nothing is stored, no approval is asked, no cap place is used.
- **Bug B (CMT-3281).** The gate's one-time ask for a tool call (`AccountPathService.proposeForAdmission()`) returns `no-approver` and stores nothing while app approvals are in `setup` (a paired device that has not accepted approvals). The refusal is decided inside the serialized proposal (`prepareProposal`, flag `forAdmission`), on the same delivery read that chooses where a request would be stored, before any request write; an existing duplicate is answered as before. `propose()` (an owner-raised change) is unchanged and still waits through setup. `GET /trust/requests` lists an open request whose `expiresAt` has passed as `expired`; this is a read-time label, nothing is written.

Why: on 2026-12-08 the Identity session's Threadline sends to other Echo sessions were refused with "There are already 3 requests waiting for app approvals to be turned on". The three places were filled by other sessions' tool-call asks no device could show, and a fourth past-expiry request still read open. Rulings: Chief 546e7628 (both are guard-class; Echo Bugs builds, Identity reviews) and 870aa878 ("a Threadline send naming a live session of this same agent is refused at once, before any approval is asked, nothing stored, no cap used, with a plain reason that names the session message route. Decided against the live session list, not a name prefix.").

## Decision-point inventory

1. **Own-session Threadline send → block.** `invariant`: Threadline has no route to a session of the same agent (agentId resolves by nickname, known agents, fingerprint or relay), so the send can never be delivered; refusing it with the working route removes nothing. Decided against the live session list only.
2. **Gate ask while app approvals are in setup → no-approver, not stored.** `invariant`: the gate already refused these calls (`approvalPresentation` blocks a setup-state ask); the only change is that the useless request is not saved.
3. **Expired label in the request list.** Display only; no decision reads it to act.

## 1. Over-block

- A send to another agent is never refused by Bug A: the target must be a running session here. A peer whose name looks like an Echo session (`echo-identity-...` when not running here) or is written with another agent's prefix (`dawn/echo-...`) is not matched. Tests cover both.
- A local session's free-text display name (for example `Luna`) never captures a bare send: a peer may use that nickname. Only the agent-prefixed tmux name, or the explicit `<agentName>/<session>` form, matches (test). A peer whose nickname equals one of this agent's tmux session names would be refused with the session route; tmux names carry this agent's own prefix, so that needs a peer to adopt it deliberately, and the sender can still use the peer's fingerprint.
- Bug B trade-off: a tool call refused during setup leaves nothing waiting for the owner once approvals are turned on; the session asks again. A duplicate of an owner-raised waiting request is refused without echoing that request's id.
- Bug B: a setup-state gate ask was already refused at the gate; nothing new is refused. Owner-raised proposals are untouched.

## 2. Under-block

- A session of this agent on ANOTHER machine is not in the local list, so a Threadline send to it keeps today's gate (asks or is refused as before). Conservative by design: never refused on a guess.
- An unreadable session list refuses nothing and keeps today's gate (test).

## 3. Level-of-abstraction fit

The own-session check lives at the one place every `mcp__*` call is evaluated, before any request is written. The setup check lives in `proposeForAdmission`, the gate-only entry point, so owner proposals keep their behaviour.

## 4. Signal vs authority compliance

Bug A narrows nothing and grants nothing: it converts an ask that could never succeed into an immediate refusal. Bug B stores less; it never turns a refusal into permission.

## 4b. Judgment-point check (Judgment Within Floors standard)

No competing signals: both points are deterministic facts (is the target a running local session; is approval delivery in setup).

## 5. Interactions

- Ordering: the Bug A check sits after the existing earlier blocks in the route and before the trust-journey admission and standing-send branch.
- `approvalPresentation()` already maps `no-approver` to `block` with the message, so the hook shows the plain reason.
- `GET /trust/requests` consumers (needs-read and console) already treat a past-expiry request as not actionable; `expired` is an existing request status.

## 6. External surfaces

The hook's reason text for two cases. No new route, config key or migration.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

The operator sees fewer dead approval requests; no new operator ask.

## 6c. Delight the user (Delight the User standard)

Not a user-facing surface beyond the request list's more accurate `expired` label.

## 7. Multi-machine posture (Cross-Machine Coherence)

machine-local by design for the live-session read: a session list is per machine, and a miss keeps today's gate, so another machine's sessions are never wrongly refused. Trust requests remain on the lease holder as before.

## 8. Rollback cost

Revert the commit; no state is written or migrated.

## Conclusion

Two small, conservative gate fixes: an impossible Threadline send is refused at once with the route that works, and requests nobody can see no longer fill the shared cap.

## Second-pass review (if required)

**Round 1: independent reviewer subagent, 8 Dec 13:38 PT (read-only).** No correctness or security blocker; neither fix widens what an agent can do. Ordering in the evaluate route confirmed (revival-mode block wins; the new check runs before anything stores a request). `expired` confirmed harmless for the dashboard and needs readers. Findings:
1. Medium, fixed: matching a bare `agentId` against a session's free-text display name could refuse a real cross-agent send when a peer's nickname equals a local label. Now a bare target matches only the tmux name; the display name only in `<agentName>/<session>`. Unit and HTTP tests added.
2. Medium, fixed: the session list was read for every gated call, and it can run a synchronous tmux check per session. Now only Threadline sends read it; an HTTP test counts the reads.
3. Low, recorded: a setup-state gate ask that duplicates an owner-raised request no longer returns that request's id; still a block. The trade-off is stated in the release note.
4. Low, noted: the qualified form uses the project name; a mismatch only means no match, the safe direction.

**Round 2: Gap Fixes non-author correctness read, tree c2665845 (990b05f7).** CONCUR. Judged the rewritten pre-existing setup test a legitimate rewrite (it encoded exactly the behaviour Bug B removes). Optional note taken: the Bug A refusal is now written to the gate's refusal trace (`logs/approval-refusals.jsonl`, status `same-agent-threadline`) so it is countable; HTTP test added.

**Round 3: Identity, tree c2665845 (HOLD b276a66c).** "proposeForAdmission() checks approvalDelivery() ... and returns only if that first read is setup; otherwise it calls ordinary propose() ... that path still treats state='setup' as app=true and persists a device request." Fixed: the separate precheck is removed; the setup refusal now sits in `prepareProposal` behind the proposal lock, on the one delivery read that decides storage, before any request write. Unit test drives the delivery state through accepted→setup, none→setup and setup→accepted and asserts exactly one read decides the ask and no request is ever written on a setup read. Re-review by Identity on the corrected exact tree follows.

## Evidence pointers

- `tests/unit/same-agent-threadline-send.test.ts`: matches by tmux name, session name and `<agentName>/<session>`; never matches another agent, a prefix look-alike, another agent's prefix, a fingerprint, other tools, malformed input, or an empty list; refusal text.
- `tests/unit/approval-request-delivery.test.ts`: setup-state gate asks return `no-approver`, block, and store nothing past the cap; owner proposals still wait; outside setup a gate ask is still saved and delivered.
- `tests/integration/trust-governed-effects-routes.test.ts`: over HTTP, own-session sends block with the route and store nothing; other-agent sends keep the ask; an unreadable session list keeps the ask.
- `tests/integration/trust-account-path-routes.test.ts`: a past-expiry request lists as `expired` and the stored record is unchanged.
- E2E tier: no new route or feature switch; the existing `POST /operations/evaluate` and `GET /trust/requests` are exercised through `createRoutes` in the integration tier.

## Class-Closure Declaration (display-only mirror)

Not a self-triggered controller. The class closed: gate asks that no surface can show, and Threadline sends that cannot be delivered, are both refused at once instead of being stored.

---
title: "Local Verify: drain one peer (no new runs accepted, its current run finishes)"
slug: "local-verify-peer-drain"
author: "echo (scaling-the-test-line)"
parent-principle: "Bounded Blast Radius"
eli16-overview: "docs/specs/local-verify-peer-drain.eli16.md"
---

# Local Verify: drain one peer

## Problem statement

On 2026-11-29 two exclusive windows on the Laptop verify peer were lost to the same race (Throughput's custody log: run record 02:18:50 PT, re-offer accepted 02:18:53). A machine owner (Machine Stewardship) can take a counting peer for exclusive work only when it holds no Local Verify run. Today the only lever is to remove the peer from the coordinator's `monitoring.localVerify.peers`, and that lever has three defects:

1. **Removal abandons the reserved run.** The coordinator's attempt poll looks the peer up in the configured list on every poll and abandons the attempt when it is missing (`LocalVerifyService.ts`, attempt poll: `if (!peer || !this.peerClient) { this.abandonRemote(entry, 'peer-not-configured', …) }`). So nobody removes a peer mid-run; they wait for the run to end.
2. **Waiting for the end loses the race.** The dispatch pass offers the next queued change to a peer whose status shows no run. Tonight the Studio re-offered #3948 to the Laptop three seconds after its previous attempt ended, before the hand edit of the list landed.
3. **It lives on the wrong machine.** The peer list belongs to whichever machine holds the coordinator lease. A lease move (the Studio restarted at 01:05 tonight) hands the line to a coordinator whose list the machine owner never touched.

What is needed: the machine owner says, *on their own machine and while a run is still going*, "accept nothing new; finish what you hold". Every coordinator, whichever machine holds the lease, then sees that machine as busy.

## Proposed design

### D1. The drain lives on the peer

The peer keeps one small durable record in its own state directory: `state/local-verify/peer-drain.json`, `{ "until": ISO | null, "reason": string, "setAt": ISO, "setBy": "route" }`. It is read through one accessor that re-reads the file each time it is called (a few hundred bytes, read at most a few times per dispatch). So a write is visible to the next decision, with no cache to go stale and no restart needed.

- File absent, unreadable as JSON, or `until` in the past: not draining (today's behaviour). A lapsed record is **ignored, never deleted on read** (a delete on read could race a new drain written in between); the first read that sees it lapsed writes one audit line `peer-drain-lapsed`, and the record stays until the next set or lift replaces it.
- `until: null`: draining until lifted. `until` must be within 7 days of the write; a longer request is refused 400 (a forgotten drain cannot strand a machine for weeks, and the route says the limit). There is no lower bound.
- A file that exists but whose `until` cannot be parsed reads as **draining** and is reported `untilUnreadable: true` (the conservative reading: someone meant to stop offers). The 7-day bound still holds: it is counted from `setAt`, and after it the record reads as lapsed and is shown `stale: true`. If `setAt` is also unreadable, it drains until lifted and is shown `stale: true` at once, so the owner sees it.

### D2. How the drain stops new work (every way a peer starts work, on the peer itself)

1. **Status.** `GET /local-verify/peer-status` reports `slotBusy: true` while draining, plus a new field `draining: { until, reason, untilUnreadable? }`. Every coordinator version already skips a peer whose status says `slotBusy` (`dispatchOnce`: `if (!st || st.inFlight || st.slotBusy || …) continue;`), so a coordinator offers it nothing at its next status read. No coordinator change is needed, and a mixed-version pool behaves correctly.
2. **Acceptance (the race-proof point).** `peerRun` refuses a new attempt while draining with the existing `peer-busy` answer. The drain is checked **first, before the failed-file-diagnosis preempt** (a refused offer must never kill a diagnosis the machine is running), and again **inside the existing `busy()` closure** of `peerRun`, so every place that already re-checks `busy()` covers it: before the awaits, after the PR or main-contains read, after the failed-file-diagnosis preempt, and the small-peer trial's final re-check after its headroom await. The block from the last await to persisting the accepted attempt is synchronous, so a drain written in the same process either lands before it (refused) or after it (the run shows in `holdsRun`). The coordinator already treats `peer-busy` as back-pressure, not a failure: it does not count toward the peer's breaker and the change is offered again later or elsewhere. An offer the coordinator chose from a status read taken before the drain is therefore still refused by the peer that owns the decision. The refusal writes the existing `peer-run-refused` line plus a `peer-drain-refused` line (`kind: 'peer-run'`) naming the drain as the reason; per drain episode only the first refusal of each kind is logged, and the total is in `peer-drain-ended`. A drain written while the diagnosis preempt is already awaiting cannot undo that preempt (it was decided before the drain existed); the offer is still refused at the next re-check.

3. **The other ways a peer starts work.** A drained machine also refuses: (a) failed-file diagnosis runs (`POST /local-verify/peer-diagnose` → `FailedFileDiagnosisPeerService.accept`): `accept` gets its own `draining()` dependency, checked next to `busy()` before and after its await. `isDiagnosisCapacityBusy()` is deliberately **not** changed, because it also drives `tick()` (which would preempt a diagnosis already running) and the coordinator's `fullVerifyWaiting` (which would stop a drained lease holder offering diagnoses to other peers); (b) borrowed-helper slices (`POST /local-verify/helper-slice`, the separate `HelperService`): while draining, a new slice request (including a `prepare: true` tree preparation) is answered with the existing `owner-busy` refusal before any work starts, which the borrowing coordinator already treats as "not now" (no breaker). Slices already queued before the drain finish, like the held verify run. Peer-baseline, peer-main-red and the small-peer trial lease only store data or renew a run already held, so they are unchanged.
4. **Arbitration.** A coordinator's main-arbitration offer goes through `peerRun` and is refused like any other. If no other arbiter is available, that quarantine episode settles as `no-arbiter` and the owner is told, exactly as a peer showing `slotBusy` is skipped today. A drain is a deliberate "not now", so this is accepted and documented in the awareness entry.

A drain never touches the run the peer already holds: it is not cancelled, not shortened, and its result is served to the coordinator's poll and imported exactly as today. A re-send of the same attempt id that the peer already holds is still answered `ok` (the existing idempotent path runs before the drain check), so a coordinator's retry of an accepted attempt is not refused.

### D3. A route on the peer

`POST /local-verify/peer-drain` on the peer's own server: Bearer auth, the same `peerGate` as the other peer routes, and **refused (403) when the request came through the Cloudflare tunnel**, using the helper routes' existing `routeRefusal(facts, { allowLoopback: true })` (as `helper-status` does: it refuses a tunnelled or same-network arrival but allows a same-machine agent over loopback), because this route can stop a machine taking work. It works whether or not the peer role is on (a machine owner may drain before turning the role on). The body takes `{ "minutes"?: number, "until"?: ISO, "reason": string (1–1000 chars), "requestedBy": string (1–100 chars, the agent or session asking, recorded as `setBy`), "lift"?: true }`:

- with `minutes` or `until`, a timed drain; with neither and no `lift`, a drain with no end; with `lift: true`, the record is removed;
- the response is `{ draining: {until, reason, setBy} | null, holdsRun: { attemptId, pr } | null, localBusy: boolean, busyReasons: string[] }`. **The window is open when `draining` is set, `holdsRun` is null and `localBusy` is false.** `localBusy` covers everything else that uses the machine: a local suite run, a foreign suite holder, a starting run, a restart pause, a failed-file diagnosis run in progress, and a borrowed-helper slice in progress. `busyReasons` names which, so the caller does not have to infer readiness from one field;
- 400 on a malformed body or an `until` beyond 7 days; 403 through the tunnel;
- writes are atomic (temp file + rename) and audited (`peer-drain-set`, `peer-drain-lifted`); the record is registered in `src/data/state-coherence-registry.json` (`category: local-verify-peer-drain`, `scope: machine-local`) and the write carries the `state-registry:` annotation.

`GET /local-verify/peer-status` (already Bearer-gated) shows the same `draining`, `holdsRun` and `localBusy`.

### D4. Observability

Per drain episode, the peer keeps counters **in memory and in its audit stream** (never written back into the drain record, so a counter update can never recreate a lifted drain): `refusedWhileDraining` (offers turned away), and `heldRunOutcome` for the run it held when the drain was set (`served` when the coordinator fetched its result, `cancelled` if the coordinator cancelled it, `none` if it held no run). When the drain is lifted or lapses, one line `peer-drain-ended` carries the episode's duration and both counters. That shows whether drains do what they are for (the held run finishes, new offers are refused) and how often they cost the line an offer.

### D5. What this does NOT do

- **No coordinator-side change and no change to the peer list.** Removing a peer from the list still abandons its run; the awareness entry says to drain instead.
- **A drained machine that takes the coordinator lease is not covered.** The drain governs work offered *to* a machine as a peer. If the drained machine becomes the lease holder, it runs its own queue locally and `peerRun` answers `is-lease-holder`. The existing lever for that case is the coordinator's own restart pause / `peerOnly`, which the machine owner already uses when they want a machine to verify nothing at all. The route's response and the status show `isLeaseHolder: true` with a plain note, so an owner who drained a machine that is also coordinating sees at once that the drain does not stop its local runs.
- **Coordinator restart-episode metric.** A drained idle peer reports `slotBusy`, so the coordinator's restart-episode accounting (`LocalVerifyService.ts`, the idle-peer count) counts it as "in its own pause". That is accurate and harmless.
- **No lane split.** See the write-up below.

## Lane write-up (integration-free peer): findings, not built here

- A verify verdict is produced by one orchestrator run over all lanes on one machine and signed by that machine (`judgePeerAttempt`, `LOCAL_VERIFY_DEADLINES.lanes`). No code path assembles one verdict from lanes run on different machines. The borrowed-helper path borrows **workers** for one machine's run, not lanes of a verdict, so there is nothing to reuse.
- Lane deadlines are fixed in the policy and are part of `policyHash`, which must match between coordinator and peer. A per-peer longer integration deadline would break the hash match by design, and would let a slow peer hold a change longer.
- Two directions for a later spec: (a) **lane-split verdicts**: the coordinator records per-lane results with their signer, and a verdict is complete when every lane has a signed green from a matching-policy machine; (b) **peer lane eligibility**: a peer advertises which lanes it can finish within the deadlines at its worker ceiling, and is offered only changes whose related lanes it can run, with the full verdict still produced by a machine that runs every lane. (a) is the general fix; (b) is cheaper but leaves a change that touches integration tests unoffloadable.
- Until then the Laptop stays out of counting (decision 2026-11-29 02:20 PT, Scaling as Laptop admission owner; Throughput confirmed).

## Decision points touched

| Point | Classification | Reason |
|---|---|---|
| Peer: accept or refuse a new attempt | `invariant` | A draining peer refuses with the existing back-pressure answer. The drain is an explicit, bounded instruction from the machine owner; no signals compete. |
| Peer: report `slotBusy` | `invariant` | Draining is one more busy reason, reported as fact. |
| Peer: accept a diagnosis run or a borrowed-helper slice | `invariant` | The same instruction applies to every kind of new work; refused with each path's existing "not now" answer. |
| Peer route: accept a drain write | `invariant` | Validation only (well-formed body, `until` within 7 days, reason length). |

## Signal vs authority

The drain is an explicit operator instruction, not a detector. It only stops the peer accepting new work for a bounded time; it never blocks, cancels or rewrites anything already running. It holds no judgement of its own.

## Verify the state, not its symbol

- Symbol: the drain record on the peer. State it claims: "the machine owner wants this machine to accept no new verify runs". Corroboration: the record is written only by the route (audited) and is shown on the peer status; the acceptance path consults the same accessor, so the symbol and the refusal cannot disagree.
- The state the operator actually wants is "this machine is free for exclusive work". That is read from the machine's own run state (`holdsRun`, `localBusy`), never inferred from the drain record alone. The route and status return all three.
- Unmeasurable: an unparseable `until` reads as draining with no end and is shown as `untilUnreadable`, never as not-draining. An unreadable file (not JSON) reads as not draining, because the route only writes valid JSON atomically; the status shows `drainRecord: 'unreadable'` so the owner can see it and rewrite it.

## Multi-machine posture

`machine-local-justification: hardware-bound-resource`. The drain describes one physical machine's availability for verify work and is enforced by that machine's own acceptance path. It must not replicate, since a drain on the Laptop must not drain the M5. **Any** coordinator, on any machine holding the lease, sees it through the peer's status and acceptance, so a lease move cannot bypass it. The decision-point rows above hold on every coordinator version.

## Self-heal before notify

No new notice source. Lapsed and ended drains are audit lines, not operator notices.

## Frontloaded decisions

- Maximum drain length 7 days per write (cheap to change after: one constant).
- Reuse the `peer-busy` answer instead of adding `peer-draining`, for mixed-version safety. The specific reason goes in the audit detail.
- Unparseable `until` reads as draining; an unreadable file reads as not draining and is shown as unreadable.

## Tests

- **Unit** (`tests/unit/local-verify-peer-drain.test.ts`, and additions to the existing peer/helper/diagnosis suites):
  - drain record parse: absent, timed, no end, lapsed (ignored + one `peer-drain-lapsed` line), unparseable `until` (draining, flagged), non-JSON (not draining, flagged);
  - `peerStatus()` reports `slotBusy` and `draining`;
  - `peerRun` refuses with `peer-busy` / detail `draining`;
  - **drain written during each awaited step of `peerRun` (the PR read, the diagnosis preempt, the small-peer headroom wait): the next `busy()` re-check refuses** (the race Throughput named, at the point that owns the decision);
  - coordinator with a fresh **non-busy** cached status: drain the peer, run a dispatch pass: the offer is refused `peer-busy`, `remoteAttempts` is unchanged, the breaker is unchanged, and the next pass after the status refresh skips the peer;
  - `peer-diagnose` refused while draining (before and after its await); a helper slice answered `owner-busy` while draining; `localBusy`/`busyReasons` list a diagnosis run and a helper slice in progress;
  - lapsed record ignored, not deleted, one `peer-drain-lapsed` line; unparseable `until` stale after 7 days from `setAt`;
  - **a diagnosis running when the drain is set survives `tick()` and completes**; **a `peerRun` arriving while draining does not preempt that diagnosis**; a drained lease holder's coordinator still offers diagnoses to other peers (its `fullVerifyWaiting` is unchanged); a drained machine that holds the lease reports `isLeaseHolder: true` in the route and status;
  - a helper slice queued before the drain completes; a new slice and a `prepare: true` request are refused `owner-busy`;
  - re-send of an already-held attempt id is still answered `ok`;
  - the held run's result is served and imported while draining (`heldRunOutcome: 'served'`);
  - coordinator side, unchanged code: a peer status with `slotBusy` from a drain is skipped, and a `peer-busy` refusal does not count toward the breaker.
- **Integration** (`tests/integration/local-verify-peer-drain-route.test.ts`): route auth, 400s, 403 with a `cf-connecting-ip` header, set timed, set with no end, lift, response fields (`busyReasons`, `setBy`), persisted file, status shows the drain, works with the peer role off.
- **E2E** (`tests/e2e/local-verify-peer-drain-lifecycle.test.ts`): two instances over HTTP (coordinator + peer, the harness the self-heal e2e already uses). The peer holds a run; drain is set via the route; the run completes and the coordinator imports its verdict; then, asserted separately, (a) a coordinator holding a stale non-busy status sends an offer and the peer refuses it `peer-busy`, and (b) after the status refresh the coordinator sends no offer; lift; the next offer is accepted.

## Rollback

Lift the drain (route) or delete `state/local-verify/peer-drain.json`; without the file the code path is today's. Revert the PR to remove the route and the status field. Coordinators ignore the extra status field.

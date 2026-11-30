# Side effects: Local Verify peer drain

Spec: `docs/specs/local-verify-peer-drain.md` (plain-English overview `docs/specs/local-verify-peer-drain.eli16.md`). Asked for by the Chief of Staff on 2026-11-29 (via Throughput) after two exclusive windows on the Laptop were lost to the coordinator re-offering work about two seconds after a run ended.

## Summary of the change

A machine owner can drain THIS machine: `POST /local-verify/peer-drain` writes a small record at `state/local-verify/peer-drain.json` (`src/localVerify/peerDrain.ts`). While it is in force, the machine:

- reports `slotBusy: true` and a `draining` field in `GET /local-verify/peer-status`;
- refuses a new full verify run in `peerRun` with the existing `peer-busy` answer, checked first (before the failed-file-diagnosis preempt) and inside the existing `busy()` closure, so every later re-check refuses a drain written while the offer was awaiting;
- refuses a new failed-file diagnosis (`FailedFileDiagnosisPeerService.accept`, a new optional `draining` dependency checked before and after its await; `isDiagnosisCapacityBusy` is NOT changed);
- answers a new borrowed-helper slice or preparation with the existing `owner-busy` answer (`HelperService.handleSlice`), checked on arrival and again after its GitHub and hold-off awaits, right before acceptance.

The run it already holds is not cancelled, shortened or refused (a re-send of the same attempt id is still answered ok), and its result is served and imported as before. The route answers `holdsRun`, `localBusy`, `busyReasons` (local suite, foreign suite holder, starting run, restart pause, diagnosis run, helper slice) and `windowOpen`. Per-episode counters (refused offers, the held run's outcome) are kept in memory and written to the audit log on lift or lapse. New files: `src/localVerify/peerDrain.ts`, the route, the state-registry entry `local-verify-peer-drain`, the awareness entry `local-verify-peer-drain.md`, and tests at all three tiers.

## Decision-point inventory

- Peer acceptance of a new run, diagnosis or helper slice: `invariant`. The drain is an explicit, bounded instruction from the machine owner, and no signals compete. A drained machine refuses with each path's existing "not now" answer.
- Peer status `slotBusy`: `invariant`. Draining is one more busy reason, reported as fact.
- The drain route: `invariant`. Validation only.

## 1. Over-block

A drain refuses work the machine could have taken: that is its purpose, and it is bounded (at most 7 days per write, with an end time or a lift). A coordinator's main-arbitration offer to a drained peer is also refused, and if no other arbiter exists the episode settles `no-arbiter`, exactly as a peer showing `slotBusy` is skipped today (documented in the awareness entry). No legitimate work is refused while no drain record exists: without the file every code path is today's.

## 2. Under-block

- A drained machine that holds the coordinator lease still runs its own queue locally (the drain governs work offered to it as a peer). The route and status say so (`isLeaseHolder`, `note`); the existing levers for "verify nothing at all" are the coordinator's restart pause and `peerOnly`.
- Borrowed-helper slices queued before the drain still run (like the held verify run).
- A drain written while `peerRun` is already awaiting the failed-file-diagnosis preempt does not undo that preempt (it was decided before the drain existed); the offer itself is still refused at the next `busy()` re-check. Named residual, covered by a unit test.
- Drain episodes (refusal counts, the held run) live in memory: a restart starts a new episode, and re-setting a drain to extend it closes the old episode as `replaced`.
- A non-JSON drain file reads as not draining (shown `unreadable` is not surfaced in the route yet beyond the absence of `draining`); only the route writes the file, atomically.

## 3. Level-of-abstraction fit

The drain sits on the peer, at the point that owns the acceptance decision, so it holds whichever machine coordinates and whatever version it runs. The coordinator-side alternative (a field on the peer list) was rejected by the standards check: a lease move would lose it, and it would need repeating on every coordinator.

## 4. Signal vs authority compliance

Not a detector: an explicit operator instruction with a bounded life. It holds no judgement and never blocks, cancels or rewrites anything already running (`docs/signal-vs-authority.md`).

## 5. Interactions

- Coordinators of every version already skip a peer with `slotBusy` and treat `peer-busy` as back-pressure (no breaker change; the attempt count is restored), so no coordinator change is needed and a mixed-version pool behaves correctly. The coordinator's status parse ignores unknown fields.
- The failed-file diagnosis `tick()` preemption and the coordinator's `fullVerifyWaiting` are untouched (both read `isDiagnosisCapacityBusy`, deliberately not changed), so setting a drain never kills a running diagnosis and a drained lease holder still offers diagnoses to other peers.
- The coordinator's restart-episode accounting counts a drained idle peer as "in its own pause": accurate and harmless.

## 6. External surfaces

One new Bearer-gated route on each machine (`POST`/`GET /local-verify/peer-drain`), refused through the Cloudflare tunnel or the same-network listener (it can stop a machine taking work), allowed over loopback. One optional field in `peer-status`. Audit lines: `peer-drain-set`, `peer-drain-lifted`, `peer-drain-refused` (first of each kind per episode only; a stale coordinator retrying each tick adds no log volume), `peer-drain-lapsed`, `peer-drain-ended` (with the total refusal count).

## 7. Multi-machine posture (Cross-Machine Coherence)

`machine-local-justification: hardware-bound-resource`. The drain describes one physical machine's availability for verify work and is enforced by that machine's own acceptance path. It must not replicate (a drain on the Laptop must not drain the M5). Every coordinator sees it through the peer's own status and acceptance, so a lease move cannot bypass it.

## 8. Rollback cost

Lift the drain (route) or delete the file; without it the behaviour is today's. Reverting the PR removes the route and the status field; coordinators ignore the field either way. No migration, no data repair.

## Class-Closure Declaration

Defect class: exclusive custody of a verify peer could only be taken by removing it from the coordinator's list, which abandons its run and races the coordinator's re-offer. Closure: structural. The drain is checked at the peer's own acceptance point, inside `busy()`, so every re-check covers it; a test writes the drain during each awaited step and during a stale coordinator offer.

## Tests

- Unit: `tests/unit/local-verify-peer-drain.test.ts` (15: the drain during the diagnosis preempt, per-episode log debounce, the replaced episode, plus the record, the route body, refusal, the race during the awaited PR read, no preempt of a running diagnosis, the held run left alone, status shape unchanged when not drained, episode counters and the lapse line); `tests/unit/localVerify/FailedFileDiagnosisPeerService.test.ts` (+2: refused before and after the await; a running diagnosis survives `tick()`); `tests/unit/localVerify/helper/helperService.test.ts` (+2: slice and preparation answered owner-busy; a drain written during the slow GitHub check still refuses).
- Integration: `tests/integration/local-verify-peer-drain-route.test.ts` (6: set/lift, persisted record, peer-status, holdsRun, helper slice in busyReasons, 400s, 403 through the tunnel, peer role off, 503 without a service).
- E2E: `tests/e2e/local-verify-peer-drain-lifecycle.test.ts` (two services built through `buildLocalVerifyService`, the coordinator calling the peer's real routes: a stale offer is refused and nothing stays reserved; a fresh status gets no offer; after the lift the next offer is accepted). Negative control: with the drain checks removed, the e2e fails at the stale-offer step and 4 unit tests fail.
- Adjacent suites green: LocalVerifyService, machineMemoryCare, FailedFileDiagnosisPeerService, helperService, the whole-tree rule tests, the Local Verify route integrations and three Local Verify e2e files.

## Second-pass review

**Reviewer:** fresh independent subagent (no authoring context), 2026-11-29 04:37 PT, on the full uncommitted diff.

Verdict CONCERN with one blocking finding, all folded:
1. BLOCKING: the helper slice checked the drain only on arrival, before seconds of GitHub/hold-off awaits. Fixed: a second check right before acceptance (the rest is synchronous), with a unit test that writes the drain inside the stubbed GitHub read.
2. The drain-during-preempt residual is now named here and in the spec, with a test. The headroom-wait path shares the same `busy()` re-check as the PR-read path (tested).
3. `busyNow()` now counts a queued preparation.
4. `peerStatus` reads the drain record once per status, so `slotBusy` and `draining` always agree.
5. Re-setting a drain closes the old episode as `replaced` with its counters (test).
6. Spec D2 audit wording corrected to what the code writes.
7. `peer-drain-refused` is logged once per kind per episode; every refusal is still counted.
Items 8 and 9 (route auth, tunnel refusal, atomic write, parse/lapse logic, diagnosis untouched) were judged OK. After the folds: the three unit files 86/86, tsc clean, full lint 55/55.

The reviewer concurs with the design once the blocking finding is fixed; it was fixed as specified.

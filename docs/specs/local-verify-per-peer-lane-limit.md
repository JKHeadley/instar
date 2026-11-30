---
title: "Local Verify: per-peer lane deadlines and a processor-use busy reading for verifier offers"
slug: "local-verify-per-peer-lane-limit"
author: "echo (Scaling the Test Line, topic 145097)"
eli16-overview: "docs/specs/local-verify-per-peer-lane-limit.eli16.md"
commitment: "CMT-2085"
parent-principle: "Verify the State, Not Its Symbol"
owner-review: "echo-increasing-throughput (verifier owner) is a named second reader; echo-pipeline-strategy checks the build PR for composition with takesWorkWhenBusy (Chief 3af83abb)"
depends-on: "CMT-2082 (PR #4142, stale-but-admitting load reading): planned to merge first; as built, either may, and the second rebases"
approved: true
approved-by: "echo (agent's own approval, 2.0 Rule 82: not a constitution or protected-list change), after the round-6 convergence report (3 internal rounds, codex round 4, 2 internal confirms) and the verifier owner's OK (Throughput 5e8701ff), 2026-11-29 14:02 PT"
review-convergence: "2026-11-29T22:01:27.379Z"
review-iterations: 6
review-completed-at: "2026-11-29T22:01:27.379Z"
review-report: "docs/specs/reports/local-verify-per-peer-lane-limit-convergence.md"
cross-model-review: "codex-cli:gpt (via Studio Turns, round 4)"
single-run-completable: true
frontloaded-decisions: 10
cheap-to-change-tags: 1
contested-then-cleared: 0
---

# Local Verify: per-peer lane deadlines and a processor-use busy reading for verifier offers

## Problem statement

The test line counts a machine as a verifier only when its full run finishes inside fixed limits, and only when the coordinator reads it as having room. Both readings are tuned for the Studio and the M5, and both keep the Laptop out:

1. **The limits are constants.** `LOCAL_VERIFY_DEADLINES` (`src/localVerify/policy.ts:31-40`) sets the lanes at unit 40, integration 45 and e2e 60 min, with `totalActiveMs` at 120 min, and `computePolicyHash()` hashes it (`:134`). `PEER_LIMITS` (`peer.ts:309-321`) adds `maxRunMs` = 60 min ("this, not a lane deadline, is what ends a stuck peer run") and `backstopMs` = 150 min. At load 45, the Laptop cannot finish integration inside 45 minutes, and any run longer than 60 minutes is ended as `run-bound` (`LocalVerifyService.ts:3010-3019`, coordinator `:3613/:3623/:4014`). Changing the constants changes the hash for every machine.
2. **The busy reading is load average per core.** `heavyHeadroom` (`src/core/machineResourceProfile.ts:153`) reads `busy` when `loadPerCore > HEAVY_WORK_FLOOR.maxLoadPerCore` (1.0, `:34`). At 13:10:25 PT on 2026-11-29, the Studio skipped the Laptop with `peer-skipped-resource machine-busy` on about 4 per core while Pipeline Strategy measured about 10 free processors. A sample on the Laptop during this review showed load 18 on 16 cores with aggregate idle at 43.6%. On macOS, load average above the core count can coexist with idle processors. *HYPOTHESIS:* disk waits are the cause; this is not verified on macOS.

Operator's standing: Justin, 2026-11-29 13:06, message 151691: tests do not yield to whoever uses the Laptop; the priority is improving the pipeline. Chief of Staff purpose check (13:00): the biggest lever is getting the Laptop counting as a peer.

This design makes both readings per peer without changing what a verdict means. A deadline hit is an `error` (orchestrator `RunError deadline:*`, `:903-922`), never a pass or a fail, so the limits are hang limits. The busy reading is a placement input.

## Proposed design

### D1. A per-peer deadline scale, carried end to end

**Config.** Entries in `monitoring.localVerify.peers[]` (type `localVerifyWiring.ts:77`, live read `:664`, parsed by `parsePeers`, `peer.ts:550`) gain an optional `deadlineScale`. It must be a finite number in [1, 2]; the default is 1. A value outside the range keeps the entry, drops the value to 1, and emits `peer-config-ignored` once per (peer, value) per process. The audit is emitted from `configuredPeers()` (the wiring reader), because `parsePeers` stays pure. `PeerTarget` widens to `{ machineId, url, deadlineScale, busyLoadPerCore }`. **There is no local (non-peer) scale.** The goal is the Laptop as a peer, and the backstop is a peer-only construct.

**Effective limits (one rule, one function).** `scaledPeerLimits(scale)` in `peerDeadlineScale.ts` multiplies `lanes.*`, `buildLintMs`, `npmCiMs`, `totalActiveMs` and `PEER_LIMITS.maxRunMs` by `scale`. `fetchMs`, `gitStepMs`, the preflight limits, the in-place wait bounds and `PEER_LIMITS.backstopMs` are not scaled. Nothing clamps.

**A scaled attempt never works through a restart.** An attempt sent with `deadlineScale > 1` is not eligible for `peerWorksThroughRestart` on either side, whatever that switch says. Its one expiry is the scaled run bound `maxRunMs × scale` (120 min at scale 2). The coordinator ends the attempt at sentAt + bound and sends `cancel`. The peer ends its own run at its accept time + bound, as a fallback a few seconds later. This is how unscaled attempts end today with the switch off. **While the coordinator's restart pause is on, a peer whose configured `deadlineScale` is above 1 is offered nothing.** That check runs per peer twice: early, right after the status read (around `:3228`), so no GitHub base read is wasted, and finally at the `restartPause` re-read (`:3292`), which is the last word before the reservation. The pause gate at `:3190` still reads only the global switch. As a result, a scaled attempt is never sent during a pause. It cannot be thrown away by a restart it was exempt from, and it cannot starve a restart by holding it (round 5, M1). This is the single absolute deadline for a scaled run. It is why the backstop and the peer's 3-hour restart hold never come into play for a scaled run (codex read, findings 1 and 2: with restart-through on, the scaled waits, preflight and kill grace could pass a 300-minute backstop, and both restart holds would end before a still-eligible run). Inside that bound the lanes are unit 80, integration 90 and e2e 120 min, and `totalActiveMs` is 240. The lanes are therefore hang limits. The run bound is what ends a slow run.
- At scale 1, every value equals today's constant, including today's restart-through behaviour (identity, tested).
- Every scaled value is non-decreasing over [1, 2], and no lane deadline exceeds the effective total. Both are tested over the whole range.
- If the Laptop's whole run needs more than 120 minutes at scale 2, the trial shows it and the range is revisited in a later change with its own wall-clock rule. This design does not try to cover it.

The record carries the effective limits the child actually ran with (see the import check below).

**Request and parser.** The coordinator puts `deadlineScale` on the `PeerRunRequest` it sends (`peer.ts:82`). It is added to the `parsePeerRunRequest` allowlist (`peer.ts:376-381`) with a strict check: a finite number in [1, 2], or absent (meaning 1). Anything else refuses the whole request with 400 `invalid-request`. The peer enforces the bound itself and does not trust the coordinator's range check. The result signature covers the field with no new digest input: `requestDigest` is sha256 over the canonical wire JSON of the body as parsed (`peerResultSignature.ts:26-28`). The coordinator digests the exact object it sends (`LocalVerifyService.ts:3334`), and the peer digests the parsed body (`:2717`) that the result signature binds (`:2979`). **Arbitration always sends scale 1** (`:2496`), and the arbiter is held to today's constants. The peer enforces this too: `parsePeerRunRequest` refuses `deadlineScale` other than 1 (or absent) for the `main` and `main-arbitration` kinds with 400 `invalid-request`, so a same-version coordinator bug cannot start a scaled main or arbitration run. The arbitration import path (`:2521`), which does not go through normal record import, checks that the signed result's scale is 1 and its effective limits are the constants. An expired arbitration attempt (`:2512`) now also sends `cancel` to the arbiter, so it releases the peer's slot instead of only clearing the coordinator's reservation (codex finding 4). An arbitration run settles a disagreement and must not wait on the slowest machine. `t.arbitration` therefore needs no scale carrier, and its expiry at `:2512` stays at the constant `maxRunMs`. Peers whose configured `deadlineScale` is above 1 are skipped when choosing an arbiter (`:2487-2496`), so a slow peer is never handed work it cannot finish inside the constants.

**Main verifies stay on unscaled peers** (owner ask, Throughput 5e8701ff). A `main` verify is never offered to a peer whose configured `deadlineScale` is above 1. While a main verify runs, no other main verify may start, and a slow peer must not keep main suspect for up to 4 hours. This is the same rule Pipeline's takesWorkWhenBusy change applies to busy-admitted peers: they take PR verifies only.

**Mixed versions.** D1 edits files inside `VERIFIER_ROOTS` (`verifierVersion.ts:56`), so the verifier version changes. A new coordinator and an old peer, or the reverse, are refused as `verifier-mismatch` before any run starts. There is no old/new run path. A record reader tolerates the new field: `validateRecord` (`record.ts:276`) does not reject unknown top-level keys.

**Carriers (no live re-read mid-run).** The `peers` config is read live and can change during a run, so the scale is fixed at dispatch and carried. Each carrier is validated on load:
1. `QueueEntry.peerDeadlineScale` on the peer (`LocalVerifyService.ts:2694-2707`).
2. `VerifyRunInput.deadlines` + `deadlineScale`, written into `<token>.input.json` by `start()` (`:4717-4744`). Today no caller sets `input.deadlines`; the orchestrator already reads it (`orchestrator.ts:270/445`).
3. `peerState.current.deadlineScale`, persisted and validated at `:800`. The peer-side judge (`:3014`) and the peer-side `run-bound` self-cancel read it.
4. `RemoteMarker.deadlineScale` on the coordinator. The coordinator-side judge (`:4018`) and the abandon points (`:3613/:3623/:4014`) read it.

**Import checks the limits the child used, not just the scale** (codex finding 5). The orchestrator is the one writer of `effectiveLimits`: it records the deadline set `d` it resolved (`orchestrator.ts:445`), not anything echoed from the request. The synthetic-error branch at `:3104` writes the same derivation from `input.json`. The check runs after the signature check. The coordinator derives `scaledPeerLimits(marker scale)` itself and refuses to import a record when any of these is true:
- the record's `deadlineScale` differs from the marker's scale;
- the scale lies outside [1, 2];
- the signed `effectiveLimits` differ from the coordinator's own derivation in any field.

The refusal is audited as `peer-record-scale-mismatch`, and the attempt is treated as failed (the entry falls back to the normal retry path). It does not open the signature breaker and does not page anyone, because a validly signed result with the wrong limits can only be a peer-side bug, so it is counted for the owner, not alarmed. Tested with a correctly signed result that has the right scale but default limits.

**A signed result gets time to show its receipt** (codex finding 3). `missing-trial-receipt` (`:3647/:3656`) today measures from dispatch. A signed `done` result first observed near the run bound could be abandoned on the first poll if its trial receipt is a little behind. The fix: the marker records `doneObservedAt` (persisted, so a restart does not reset it). The receipt check calls the receipt missing only after `max(sentAt + scaled run bound, doneObservedAt + 5 min)`. An early result therefore still waits until the run bound, and a late one gets 5 minutes. The coordinator's hold covers this: `holdUntil` = sentAt + scaled bound + 5 min + one poll interval (60 s), capped at 126 min.

**Every read of the run bound, routed.** Each read goes through `scaledPeerLimits(carrier scale)`. The backstop reads stay constant, because scaled attempts never reach them, and each one gains a `scale > 1 → not eligible` guard instead:
- `LocalVerifyService.ts:3019`: peer-side self-cancel, scale from `peerState.current`.
- `:3571`: adoption wait review point, scale from `RemoteMarker`.
- `:3613/:3623`: coordinator abandon, scale from `RemoteMarker`.
- `:3658`: `missing-trial-receipt`, scale from `RemoteMarker`.
- `:4017`: the `done` path in `remoteAttemptEnds`, scale from `RemoteMarker`.
- `peer.ts:238`: `judgePeerAttempt` is never entered for a scaled attempt (guard), and is unchanged otherwise.

`:2512` (arbitration expiry) stays unscaled by the rule above. A grep test lists every `PEER_LIMITS.maxRunMs`, `PEER_LIMITS.backstopMs` and `PEER_RESTART_HOLD_MS` read and fails on an unrouted new one.

**Stall judge.** `stallWindowMs` (`peer.ts:214-223`) mostly uses each running file's recorded duration on that machine times the run's measured slowdown. The lane deadline is used only for a file with no history, so the scaled lane deadline changes only the no-history case. A scaled attempt never reaches the restart-through progress judge, because it is not restart-through eligible. It ends at its scaled run bound like any unscaled attempt with the switch off. `judgePeerAttempt` (`:238`) is unchanged for unscaled attempts. The tests assert the no-history case and that a scaled attempt never enters the judge.

**Restart holds, both sides.**
- **Peer side.** `restartHoldUntil` (`:892-905`) is unchanged. It was meant to take `startedAt + scaled maxRunMs` for a scaled run; as built it keeps its constant 180-minute ceiling, which already exceeds the 120-minute scaled bound, so no scaled run loses its hold. (Corrected at build; the earlier text described a change that was not made.)
- **Coordinator side.** `PEER_RESTART_HOLD_MS` (61 min, `src/core/PlannedRestartVerifyGuard.ts:43`) exists because of the 2026-11-15 loss (PR 3198, 22 peer-minutes). `writePeerHold` (`:3939`) now writes a per-attempt `holdUntil` = sentAt + scaled `maxRunMs` + import grace (5 min) + one poll interval (60 s). The hold audit's persisted state carries the same per-attempt `holdUntil`. `holdUntil` reaches the hold file by widening the return shape of `qualifyingPeerAttempts` (`:3952-3971`). Two readers honour `min(entry.holdUntil ?? sentAt + PEER_RESTART_HOLD_MS, sentAt + PEER_RESTART_HOLD_MAX_MS)`: the in-process `restartHolds` (`:1511`) and the lifeline supervisor's read of the hold file (`PlannedRestartVerifyGuard.ts:203`). `PEER_RESTART_HOLD_MAX_MS` is a new scale-free constant: 2 × `maxRunMs` + 5 min + 60 s = 126 min, the most the range allows. It stays inside the restart request's own 3-hour ceiling. `auditPeerHolds` (`:3984` `pastBound`, `:3994` `boundAt`) reads the same per-attempt `holdUntil`, so the bound-reached audit fires when the hold actually ends.
- **Residual, named.** A lifeline still running old code keeps the 61-minute hold until its own restart. Rollout order: the coordinator's lifeline must restart onto the new code before Stewardship sets a scale above 1. No peer-side residual remains, because a scaled run never uses restart-through.
- **Drift test.** The existing drift test is extended so that both holds are at or above the scaled run bound + 5 min import grace + 60 s poll (126 min at scale 2) for every scale in range. A further test puts a pending coordinator restart at minute 100 of a scale-2 attempt; the hold keeps it pending until the result is imported.

**Policy hash.** `LOCAL_VERIFY_DEADLINES` is unchanged, so `computePolicyHash()` is unchanged and a scaled run reports the same `policyHash`. The doc comment at `policy.ts:1-9` says deadlines are hashed because "a record's verdict depends on" them. It is left as it is (as built); the argument for a scale beside the hash is: a deadline hit yields `error`, never pass or fail, so a bounded per-peer scale on the hang limit is not a verdict input. The scale is recorded beside the hash.

**Operator surface.** The `GET /local-verify` peers rows show `deadlineScale`. A record's status line adds `held to 2.0× limits` when the scale is above 1, inside `STATUS_LIMIT` (`record.ts:390-395`), with the lane counts kept first so they never truncate.

### D2. The busy reading for verifier offers uses processor idle, scoped to the Local Verify seam

**Scope.** The rule applies ONLY at the Local Verify peer-fit seam (`peerFit` in `src/commands/server.ts:27941`). It is an options object passed as a new trailing (fifth) argument after the existing `nowMs`: `heavyFit(cap, pending, nowMs, extraLoadPerCore, { busyRule: 'cpu-first', loadThreshold })` (the real order: `heavyFit(m, pendingHeavy, nowMs, extraLoadPerCore)`, `machineResourceProfile.ts:195`; the seam passes only two arguments today, so it passes `Date.now()` and `0` explicitly). The `peerFit` seam (`LocalVerifyService.ts:1018`, `server.ts:27932`) changes from taking a machine id to taking the `PeerTarget`, so it can read `busyLoadPerCore`. Small-peer admission at the same seam reads the same headroom, so it changes with it; it is covered by the same tests. Every other caller of `heavyHeadroom` and `heavyFit` passes no option and is byte-identical to today: `agentSessionPlacement.ts:113/116`, `heavyWorkPlacement.ts:76` and `PlacementExecutor.ts:325`. The `reason` union gains `machine-busy-cpu`, which only the seam can produce. A test pins that the other three callers never see it, nor `machine-saturated`.

**Windowed idle reading.** A single `cpuIdlePct` is one `os.cpus()` delta over 15 s (`machineLoadReport.ts:490-504`). The load average it replaces is a one-minute average, and the machine's own verdict uses a 2-of-3 quorum. The sampler therefore adds `cpuIdlePctWindow` to the report: the **minimum** of the last `VERDICT_WINDOW` (3) samples' `cpuIdlePct`, or null when fewer than 2 non-null `cpuIdlePct` samples are present (the first sample is always null, `:502`). It is clamped on receive like `cpuIdlePct` (`:273`). The sender adds it only when it is non-null, so reports from senders without it stay byte-identical. The receive check builds a new object from named fields, so an older receiver drops it. The seam reads `cpuIdlePctWindow` only. A report without it (an older sender, or a cold sampler) uses the load-average rule.

**Reading.** At the seam, with a fresh report (or a stale-but-admitting one under CMT-2082), the machine is busy when `cpuIdlePctWindow − charge < HEAVY_WORK_FLOOR.minCpuIdlePct`. The new constant is 20, twice the sampler's `saturatedCpuIdlePct` of 10, so placement backs off before the machine's own verdict turns saturated. The charge is in idle points: `(pending × PENDING_HEAVY_PER_CORE + extraLoadPerCore) × 100`. A per-core charge of 0.5 means half of every core, which is 50 points. Two quick heavy offers therefore read as busy on any machine, whatever its core count. When `cpuIdlePctWindow` is null, the load-average rule applies as today, with the threshold `loadThreshold ?? HEAVY_WORK_FLOOR.maxLoadPerCore`.

**Per-peer fallback threshold.** Peer entries gain an optional `busyLoadPerCore`, a finite number in [1, 8] (out of range is ignored and audited as above). `peerFit` reads it from the parsed `PeerTarget` and passes it as `loadThreshold`. It applies ONLY to the load-average fallback. With a windowed idle reading present, it is not read. It is never a waiver of the idle rule.

**What stays.** Saturated or impaired row verdicts refuse before any number is read. At the seam they report a **separate reason, `machine-saturated`**, not `machine-busy`, so no busy override can reach them (round 5, M3). The fleet callers keep today's `machine-busy` for this case, because the new reason exists only under the seam option. Memory pressure (`peerMemoryReason`, checked before `heavyFit` at `server.ts:27938-27940`) keeps a machine out. The size floor and `heavyWork: allow | deny` are unchanged. `load-unknown` and CMT-2082's stale-but-admitting rule (including its `heavyPending > 0` refusal) are unchanged. `fitPeers` still sorts on `loadPerCore` (`LocalVerifyService.ts:2306-2318`), so the Laptop is offered last among fitting peers. That ordering is not changed here.

**Fit is decided again just before the reservation** (codex finding 6; round 5, M2). `fitPeers` runs before the service awaits the peer's status and prepares the queue entry (`:3181/:3211`). Today only small-peer trials re-check fit before reserving (`:3283/:3304`).

Immediately before the reservation is persisted, for every peer, the service now re-runs the **whole fit decision for that one peer** with current pending heavy work. That means steps 1 to 3 of D2b, including Pipeline's opt-in. A bare `heavyFit` call is not enough.
- If the result is `admitted-busy-optin` and the chosen entry is `main`, the offer is refused.
- If the result is `skipped`, the offer is dropped.

Either way the decision column reads `skipped-at-reserve`. Tests cover three cases:
- pending work changes while the preparation is awaited, and the offer is dropped at reserve;
- an opt-in peer that is busy at both reads is admitted for a PR;
- the same opt-in peer with `main` chosen is skipped at reserve.

**Operator surface.** The `peer-skipped-resource` audit carries the reading it used (`cpuIdlePctWindow` with the charge, or `loadPerCore` with the threshold). No care-page row shows a skip reason today, so there is no wording to change; the audit row is the surface. (Corrected at build: this sentence promised wording on a row that does not exist.)

### D2b. Composition with Pipeline Strategy's `takesWorkWhenBusy` (Chief 3af83abb)

Pipeline Strategy's per-peer opt-in `takesWorkWhenBusy` in `LocalVerifyService.fitPeers` lands first. This design builds on top of it and adds no second override:
1. These refusals run first and are unchanged: an offline row, a saturated or impaired row verdict (reason `machine-saturated`), memory pressure, and `load-unknown` (the last only for a peer without Pipeline's opt-in: build amendment 1). At this seam a row that is not online, or whose last load report reached this router over 120 s ago, reads `machine-offline` instead of `load-unknown`, and no opt-in reaches it (Throughput, owner, message 806059a3, during the build). No override waives them, for a pull request, `main` or an arbitration. A test covers this: a saturated row with the opt-in is skipped.
2. The D2 busy reading runs next: windowed processor idle, falling back to load average with `busyLoadPerCore`. It produces one of three outcomes: `room`, `machine-busy-cpu` or `machine-busy`.
3. Pipeline's `takesWorkWhenBusy` applies only when step 2 reads busy. A peer with the opt-in is admitted for PR verifies only, exactly as Pipeline's rule says. A peer without it is skipped.
4. No `main` verify and no arbitration goes to a peer that is either busy-admitted (Pipeline) or scaled above 1 (this design). This is one rule.

**One audit row shape.** Both `peer-skipped-resource` and the admission audit carry four things:
- the reading used: `cpuIdlePctWindow` with its charge, or `loadPerCore` with its threshold;
- the busy outcome from step 2;
- the row's load verdict, and which saturated signals its latest sample shows (added after Pipeline's composition check; the two-of-three tally behind the verdict is not in a report, so this is one sample, for the audit only);
- the decision: `admitted`, `admitted-busy-optin`, `skipped` or `skipped-at-reserve`.

Pipeline's field is read, never duplicated. If Pipeline's PR changes the field name or the audit shape, the build follows Pipeline's names.

### D3. Interaction with the Laptop's own gates

The Laptop's heavy-turn wrapper and its five-quiet-console-minutes owner gate (Stewardship, 2026-11-29) are outside this design and keep their authority. A peer that refuses (`peer-busy`, drained, owner gate) is unchanged. Throughput's one-dispatch watcher (one dispatch when the Laptop's load drops under 16) is a bridge; Throughput retires it once the windowed idle reading is live at the seam.

**Precondition for the goal, stated honestly.** At load 4 per core, `loadPerCore > saturatedLoadPerCore` (1.5) is always one pair signal (`machineLoadReport.ts:205`), so any event-loop lag above 300 ms makes the row `saturated`, which refuses before D2 is ever read. Before the trial predicts the Laptop counts, the trial report reads the Laptop's verdict history for that window. If the row reads saturated, D2 alone does not admit it, and that is recorded as the result.

### Build amendments (29 Nov, during the build; each is one clause)

These were written after the round-6 convergence and the 14:02 approval, so neither covers them. They were read by the build's second-pass reviewer and by no convergence round or cross-model pass. Amendment 1 relaxes a converged rule (load-unknown as a hard refusal) for opted-in peers; it is at Pipeline Strategy's request and goes to the verifier owner (Throughput) for an explicit OK on the pull request.

1. **load-unknown under Pipeline's opt-in** (Pipeline Strategy, composition check, message c37752f7). For a peer that has opted in with `takesWorkWhenBusy`, `load-unknown` stays overridable by the opt-in, exactly as in Pipeline's change. For every other peer it remains a hard refusal. The reading flap that caused it is also closed at the same seam by CMT-2082 (#4142): an admitting reading up to 120 s old counts. Saturated or impaired stays a hard `machine-saturated` refusal ahead of the opt-in. That is a recorded change of behaviour: Pipeline's opt-in overrode those verdicts before, because they shared the `machine-busy` reason.
2. **The `peerFit` seam keeps its machine-id argument** and gains the parsed `PeerTarget` as an optional second argument (`(machineId, peer?)`). Test fakes that read only the id still work. The server seam reads `peer.busyLoadPerCore`.
3. **The per-attempt hold applies at every scale**: `holdUntil` = sentAt + scaled run bound + 5 min + 60 s. That is 66 min unscaled, up from the flat 61. The 5 minutes are the receipt grace this design adds for every attempt (codex finding 3). An old-shape hold entry without `holdUntil` keeps 61 min.
4. **The early pause check** (the per-peer refusal after the status read) uses the pause value from the pass's previous decision. It reads nothing new and has no side effect. The final check, at the reservation, reads the pause fresh.
5. **A restored peer-side scale outside [1, 2] is dropped** (it reads as 1). A coordinator marker carrying one keeps its reservation and loses only that field, so it is judged unscaled and a record run under a scale is refused on import.

## Decision points touched

| Decision point | Classification | Floor / arbiter |
|---|---|---|
| Effective peer limits (`scaledPeerLimits`) | `invariant` | basis: external-constraint; evidence: the verifier policy hash (`computePolicyHash`, `policy.ts:134`) must be identical across peers, so the limits stay constants and the per-peer factor is a bounded config value (1 to 2) fixed at dispatch, linear, identity at 1; a judged limit would let two peers disagree about when a run is a hang. |
| Peer request admission of `deadlineScale` | `invariant` | basis: enumerable-domain; evidence: the value is a number in a closed range [1, 2] or absent; anything else is malformed input on a signed wire request (`parsePeerRunRequest`, `peer.ts:376-381`), so refusing it is a schema check, not a judgment. |
| Record import scale check | `invariant` | basis: irreversible-consequence; evidence: an imported record becomes the verdict a merge relies on; a record held to different limits than the coordinator dispatched cannot be trusted, so equality with the marker is required and a mismatch fails the attempt into the normal retry path. |
| Verifier-offer busy reading at the Local Verify seam | `invariant` | basis: external-constraint; evidence: the reading feeds an existing deterministic placement floor (`HEAVY_WORK_FLOOR`, `machineResourceProfile.ts:34`) that every caller shares; the line is twice the sampler's own saturated threshold (`saturatedCpuIdlePct` 10, `machineLoadReport.ts:110`) so placement backs off before the machine's verdict turns saturated; saturated/impaired and memory pressure refuse first. |
| Stall judge window and restart holds for a scaled run | `invariant` | basis: irreversible-consequence; evidence: releasing a restart hold early kills a run in flight (the 2026-11-15 loss, PR 3198, 22 peer-minutes), so the hold is a per-attempt time written at dispatch (scaled run bound plus 5 minutes of import grace), capped at 126 minutes, with the 61-minute constant as the fallback. |
| Which machine is offered a verify | `invariant` | basis: irreversible-consequence; evidence: a main verify blocks every other main verify while it runs, so a peer with a scale above 1 is never offered main or arbitration work (owner ask, Throughput 5e8701ff); otherwise unchanged (`fitPeers`: eligible filter, then `loadPerCore` sort). |

## Verify the State, Not Its Symbol

| Detector | Symbol | State claimed | Corroboration | Unmeasurable |
|---|---|---|---|---|
| Processor-idle busy | `loadReport.cpuIdlePctWindow` (minimum of the last 3 samples) | the machine has processor time for a lane | the sampler's own verdict (saturated needs 2 pair signals on 2 of 3 samples) refuses first; pending heavy items charge the reading; once a run starts, its progress is judged by the stall window, not by this reading | no window → today's load-average rule; no report → `load-unknown` (never idle). On darwin, `os.cpus()` counts I/O wait as idle, so a disk-saturated machine reads idle: the residual is named, and the trial watches lane times. The aggregate over 16 cores includes 4 efficiency cores (sample: E-cores 16-27% idle, P-cores about 50%), so the aggregate can overstate lane room. |
| Scaled limits | the scale fixed at dispatch on the signed request | this peer needs this much longer for a hang-free lane | the record carries the scale and effective limits, and import refuses a mismatch; the stall judge still ends a run that stops progressing; the scaled run bound (120 min at most) ends every scaled run | scale absent → 1 (today's limits) |

## Multi-machine posture

`unified` by read. The readings are the pool rows every machine already receives; the windowed idle is one more field on the same report. The scale rides the signed request and is recorded in the result, so any machine that reads a record sees the limits it was held to. The per-peer entries live in the coordinator's existing `peers[]` list. There is no new per-machine durable state beyond the carriers named in D1, which live where the run lives.

## Frontloaded Decisions

1. Scale, not per-peer constants: the policy hash must stay the same across peers. **Decided.**
2. Every scaled limit is linear in the scale over [1, 2], and there is no clamp rule. A scaled attempt never works through a restart; its scaled run bound is its single absolute deadline. **Decided** (codex findings 1 to 3).
3. Arbitration always runs at scale 1, and peers with a scale above 1 are not chosen as arbiters. Main verifies are never offered to a peer with a scale above 1. **Decided** (owner OK, Throughput 5e8701ff).
4. Rollout order: the coordinator's lifeline restarts onto the new code before any scale above 1 is set. **Decided.**
5. The Laptop's first scale (2.0, from its measured lane times) is an operating value that Stewardship sets as a config change after the PR lands. It is not a design question. **Decided.**
6. No local (non-peer) scale in this design. **Decided.**
7. The processor-idle rule is scoped to the Local Verify seam by an option; the fleet-wide placement callers are unchanged. **Decided.**
8. Windowed idle = minimum of the last 3 samples (conservative). **Decided.**
9. Range bounds: scale [1, 2] (linear, nothing clamps); `busyLoadPerCore` [1, 8]; idle line 20 points. Out-of-range config is ignored and audited, never clamped. **Decided; cheap to change afterwards (constants with tests), and observable in the record and the audit.**
10. Mixed verifier versions never run each other's requests. **Decided** (existing `verifier-mismatch`).

## Agent awareness and config

- One awareness entry `src/data/awareness/local-verify-per-peer-lane-limit.md`: what `deadlineScale` and `busyLoadPerCore` mean on a peer entry, that Stewardship sets them, and where the record shows them. No migration needed for the entry itself.
- Config: the two keys are optional fields on existing `peers[]` entries, with no default to write, so `migrateConfig` adds nothing. Validation lives in `configuredPeers()` as described. `monitoring` is patchable, so the PATCH path writes them as-is and the same reader validation applies; no separate PATCH validator is added.

## Rollout and maturation

- D2 is live at the Local Verify seam with no switch. It changes only which verifier offers go ahead. Rollback is to remove the window field read at the seam (one line), or to revert. Other placement callers are untouched, so there is no fleet blast radius.
- D1 is off until a peer entry carries `deadlineScale`. The Laptop's entry is set by Stewardship after this lands: 2.0 as the first value from its measured lane times, then tuned on the trial results.
- Maturation ladder entry `localVerify.perPeerLaneLimit`, finished: `shipped` (seam reading live, scale opt-in per peer) → `trialed` (one Laptop run counted inside its scaled limits, with the verdict history recorded) → `default` (Stewardship sets the Laptop's scale from measured times).
- Residual risk, named: per-test timeouts (`testTimeout: 120000` in the vitest configs) are not scaled, so an overloaded Laptop can still turn slowness into `fail` records. Only isolation re-runs (`isolationRerunMaxFiles`) clear these. The trial watches the Laptop's fail-versus-main rate.

## Maturation plan

- **test-agent-live:** a throwaway agent pair (coordinator and peer) on real routes. A peer entry carries `deadlineScale: 2`. The integration and e2e tests exercise dispatch, the signed result, the record and `/local-verify`.
- **dev-agent-live:** the development agent's own verify line. The windowed idle reading is live at the seam on merge. The Laptop's entry gets `deadlineScale: 2` from Stewardship only after the coordinator's lifeline has restarted onto the new code.
- **fleet:** the code ships to every agent on merge. The scale is opt-in per peer entry, so no other agent changes behaviour until its own config carries a scale.
- **graduation criterion:** one Laptop verify of a real PR, held to scale-2 limits, returns a counted verdict. All four of these are observed: the record carries `deadlineScale: 2` and the effective limits; the policy hash equals the Studio's; no lane hit a deadline; the offer's audit row shows the processor-idle reading. Zero fails: if any one is missing, the criterion is not met.
- **dark-window:** at most 3 days from merge to the Laptop's first counted run. If it is not met by then, the reason and a new date go on CMT-2085. It is never left dark silently.
- **ladder:** localVerify.perPeerLaneLimit

## Tests

As built, some cases below are narrower or absent. The side-effects review lists what is not covered (receipt grace across a restart, the scale in the HTTP result, and others).

- Unit `policy` / `scaledPeerLimits`: scale 1 is the identity on every field; 2.0 doubles lanes, build, npm ci, total and run bound, but not fetch, git, preflight, waits or the backstop; every field is non-decreasing over [1, 2] (sampled at 0.1 steps); no lane deadline exceeds the effective total; out-of-range input is never accepted.
- Unit grep test: every `PEER_LIMITS.maxRunMs` / `backstopMs` read is in the routed list or the arbitration exception.
- Unit `PlannedRestartVerifyGuard`: an entry with `holdUntil` holds to it (capped at 126 min); an entry without it keeps 61 min; the drift test holds for every scale in range.
- Unit `peer.ts`: `parsePeers` keeps the entry and drops an out-of-range value; `parsePeerRunRequest` accepts 1, 1.5 and 2 and accepts absence; it refuses 0.5, 2.5, NaN, a string and Infinity; it refuses 2 for the `main` and `main-arbitration` kinds; `judgePeerAttempt` is never entered for a scaled attempt, and is unchanged for a no-history unscaled file.
- Unit `machine-resource-profile`, at the seam option: windowed idle 15 → `machine-busy-cpu` whatever the load; windowed idle 50 with load 4 per core → room (the Laptop case); one pending item on 16 and on 8 cores charges 50 points; `extraLoadPerCore` is converted; null window → today's load rule; `busyLoadPerCore` 4 admits 3.5 per core only on the fallback; saturated, impaired and memory pressure still refuse first. Without the option: byte-identical to today for the same inputs, including on `agentSessionPlacement` and `heavyWorkPlacement`, which never produce `machine-busy-cpu` or `machine-saturated` (they keep `machine-busy` for a saturated row); small-peer admission at the seam follows the new rule.
- Unit `machineLoadReport`: `cpuIdlePctWindow` is the minimum of the last 3, null under 2 samples, and clamped on receive.
- Unit `LocalVerifyService`: carriers survive a restart (`QueueEntry` → `input.json` → `peerState.current` → `RemoteMarker`); `run-bound` with scale 2 does not fire at 70 min and does fire at 120 min, with `peerWorksThroughRestart` both on and off (a scaled attempt is never restart-through eligible); a signed `done` observed at 119 min with its receipt 2 min behind is imported, not abandoned, and survives a restart between the two; a result with the right scale and default limits is refused; an expired arbitration sends `cancel`; a pending-work change during the awaited preparation drops the offer at reserve; a coordinator restart at 90 min into a scale-2 run keeps the hold; an import with a mismatched scale is refused and audited without opening the breaker; arbitration sends scale 1, expires at the constant, and never picks a scaled peer; a main verify is never offered to a scaled peer.
- Integration (`local-verify-peer-routes.test.ts`): a peer-run request with `deadlineScale: 2` reaches the run input with the scaled limits and the same `policyHash`; the signed result carries the scale; a request with `deadlineScale: 3` gets 400.
- E2E: two services over real routes; the coordinator with a `deadlineScale: 2` peer entry dispatches, the peer's record returns with the scale and effective limits, and `/local-verify` shows them; the policy hash is equal on both.

## Open questions

*(none)*

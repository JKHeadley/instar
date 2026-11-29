# Side-Effects Review — Deferred role restart after a self-lapse, plus lease-lapse attribution

**Version / slug:** `lease-lapse-deferred-role-restart`
**Date:** `2026-11-28`
**Author:** `echo`
**Second-pass reviewer:** independent reviewer subagent (see Second-pass review)

## Summary of the change

Spec: `docs/specs/lease-lapse-deferred-role-restart.md` (converged in 6 rounds, approved). Tier 2 (lease safety). It touches about 15 files with roughly 1,100 added lines, including tests. Effort: 6 spec rounds, at the Tier-2 cap, and that is high for a stopgap with an R5 sunset; most of the rounds went to the attribution record.

- `src/core/roleFollowRestart.ts`: pure eligibility (`demoteDeferralBlocker`), the ordered re-check table (`decideDeferralRecheck`), and the `RoleRestartDeferral` controller (paused-time budget per episode).
- `src/core/LeaseCoordinator.ts`: read-only `leaseLapseState()` from one view sample, the own epoch-advancing acquisition count, the recovery path, and relinquish since the last confirmed renewal.
- `src/core/MultiMachineCoordinator.ts`: `roleChange` carries its reason, plus read-only seams (`leaseLapseState`, `lastTransitionReason`, `reconcileRoleNow`), the deferral status in `syncStatus`, renew-timer gap tracking, and holding-edge and acquire-attempt observers.
- `src/commands/server.ts`: `reconcileRole` calls `RoleRestartDeferral.step()` first. The awake-boot ingress gate, the late-bound Telegram topology and event-loop reader, the attribution recorder, and markers on every awake-boot site are also here.
- Evidence-only instrumentation: `src/core/LeaseLapseRecorder.ts`, a ring in `WriteAdmission`, per-peer health in `HttpLeaseTransport`, git medium health in `GitLeaseStore`, and `src/core/leaseWireErrorClass.ts`.
- `src/core/awakeBootIngress.ts` and `src/core/pollFollowsLeaseLive.ts`: the latter is a shared helper, also used by the handback chokepoint.
- Config types, the dev-gate registration, the coherence-manifest exclusion, the feature-ladder entry, an awareness entry, and a self-action registry entry.

## Decision-point inventory

- Role-restart timing after a demote: **modify**. The change defers it only after a pure self-lapse, and only when every awake-boot actor is role-gated.
- Fence and holding (`holdsLease`), the scheduler pause, the poll intent and read-only state: **pass-through, unchanged**.
- The 15-minute role-restart throttle and the Local Verify hold: **pass-through, unchanged**.

---

## 1. Over-block

The change blocks nothing that used to happen, except the role restart after a pure self-lapse, and that restart is the cost being removed. A legitimate restart that could now be delayed is one where a restart would genuinely help a process that cannot re-acquire. That case is bounded by the paused-time grace (300 s by default, 15 min at most), after which the restart is requested exactly as today.

## 2. Under-block

Two cases still restart for nothing:
- A self-lapse on a machine whose Telegram polling is server-owned, or where `pollFollowsLease` is not live. This is the deliberate, safe default.
- Any demote that is not the machine's own fence (`lease-pull`, a heartbeat takeover, a handoff yield, a contested relinquish), which restarts exactly as today.

A slow flap (fenced just under the grace, then holding for more than 5 quiet minutes, repeatedly) never reaches the restart path; each episode re-acquires without a restart, which the spec accepts because every such episode ends holding. The change does not reduce lapses themselves (TTL/3 renewal and lower-priority test workers are separate changes), and it does not shorten the paused window (an acquire attempt from the renew timer could follow separately).

## 3. Level-of-abstraction fit

The decision sits where the restart decision already lives (`reconcileRole`) and consumes the lease layer's facts through read-only accessors, so it does not duplicate the fence. The fence remains the only safety authority. The controller is a pure module so it can be tested without a server.

## 4. Signal vs authority compliance

Compliant. The controller gains no blocking authority over actions. It can only withhold a restart the process asked of itself, and it fails toward today's restart on every unknown: unresolved topology, null lease state, an unverifiable lease, the switch off (checked first, before any state is read), ingress lost, or a throw while reading the lease state (step() catches it, ends any active deferral as failover-restart, and returns 'proceed'). The attribution record is signal only: it gates nothing, and every recorder entry point catches its own failures, including the decision note made before the restart request. Reference: `docs/signal-vs-authority.md`.

## 4b. Judgment-point check

Not a judgment point. The eligibility rows are invariants over a closed verdict domain and verified reads. The grace is a deterministic rung inside a complete floor (a clamp of [240 s, 15 min], a conservative default and a fallback), as converged in the spec's Decision points touched.

## 5. Interactions

- **role-restart-withdrawn:** unchanged. A deferral writes no request, so there is nothing to withdraw. After a deferral ends, today's same-as-boot branch runs as before.
- **planned-restart-keeps-lead:** a clean re-acquire never reaches `requestRoleRestart` (no announcement, no lease-continuity episode), because `step()` never falls through while a deferral is active, and the controller is not driven by `leaseEpochChange`.
- **Open PR #3990** edits the same `reconcileRole` `.finally` block. Whichever lands second rebases, and there is no design overlap.
- **Re-entrancy:** the grace row's reconcile emits `roleChange`, which calls `reconcileRole` again. `step()` is re-entrant-safe (it answers 'hold' while stepping), and the outer run settles exactly once (unit-tested).
- **Churn breaker:** unchanged. It still counts role flips.

## 6. External surfaces

- New authed `/health` field `multiMachine.syncStatus.deferredRoleRestart`.
- New log file `logs/lease-lapse.jsonl`.
- A new awareness entry.
- `roleChange` gains an optional third argument, which existing listeners ignore.

The behaviour depends on timing (the lease tick every 120 s and the 60 s reconcile), and those cadences are unchanged.

## 6b. Operator-surface quality

No operator surface. Not applicable.

## 6c. Delight the user

- Screenshots: no visible change. The change alters server restart timing and adds a log file and a `/health` field; no screen moves.

## 7. Multi-machine posture (Cross-Machine Coherence)

- **Deferral state:** machine-local by design, with machine-local-justification hardware-bound-resource. It is the in-memory state of one running server process, derived from the unified lease, and it ends at restart. It is proxied-on-read through each machine's authed `/health`.
- **Attribution log:** per machine (each machine's own view), proxied-on-read through the files read route. Segments are 900 KB, under its 1 MiB cap.
- **Lease:** unchanged and unified.
- **Notices:** none are added, so one-voice gating is not affected.

## 8. Rollback cost

Rollback is cheap. Setting `multiMachine.deferRoleRestartOnSelfLapse: false` restores the shipped path byte for byte. It is read through `liveConfig` at every decision and re-check, so it takes effect without a restart and ends a running deferral at its next re-check. A release revert leaves only a harmless log file. There is no data migration and no agent-state repair.

## Conclusion

The change removes restarts that serve no purpose after a pure self-lapse, without touching the fence that keeps two machines from acting. Every uncertain case falls back to today's path. It is dev-gated, with a feature ladder and an R5 sunset.

## Second-pass review (if required)

**Reviewer:** an independent reviewer subagent on Claude Fable 5.2, a different model from the author (Opus 5.5). It read the exact worktree diff against the spec commit and ran no tests.
**Independent read of the artifact: concur**

First read: concern. The safety claims held, but three artifact statements were not yet true:
- a throw while reading the lease state could suppress the restart path even with the switch off;
- the switch was read from the boot config, not live;
- one recorder call could throw into the role decision.

There were also smaller points: the `/health` shape, the same-epoch label, and the pending-request guard. All are fixed in this change and unit-tested:
- `step()` catches and falls back to the restart path;
- `enabled()` is checked first;
- the switch is read through `liveConfig`;
- every recorder entry point catches;
- the label follows `lastRecoveryPath`;
- the `ownRoleRestartPending` file check stands behind the guard.

Second read: concur.

**Dual scheduler and dual poller during a deferral (the Chief of Staff's required line).** Confirmed against the code: two machines can never both run the scheduler or both poll Telegram during a deferral.
- **Scheduler.** It is paused on demote by the unchanged `roleChange` handler in src/commands/server.ts, and read-only is set in `reconcileRoleToLease` in src/core/MultiMachineCoordinator.ts. Its only resume on the lease path is a `roleChange` to awake, which `reconcileRoleToLease` emits only when `holdsLease()` is true. The grace row's `reconcileRoleNow()` goes through the same check. `JobScheduler` refuses to run while paused or read-only.
- **Telegram polling.** Server-owned polling, an unresolved topology, or lifeline polling without `pollFollowsLease` live is ungated and refuses the deferral, re-checked on every run (src/core/awakeBootIngress.ts). Lifeline-owned polling stops on the standby poll intent that `reconcileRoleToLease` publishes before the role event (src/lifeline/pollDecision.ts).
- **Holding.** The change adds no path to holding: the `LeaseCoordinator` diff is bookkeeping and read-only accessors, and `holdsLease()`, suspension, CAS and the acquire rules are untouched.

**Delta review, 2026-11-29 00:21 PT (Local Verify silent-fallback fix).** Local Verify failed on the silent-fallback ratchet (495 against 493). Both new catches were in LeaseLapseRecorder.openEpisode: the event-loop window read and the medium-health read. Each now reports through DegradationReporter, naming the cause and what the episode record loses. The fallback values are unchanged ({status: 'disabled'} and null), so the spec contract is unchanged. An independent reviewer subagent on Sonnet 5.5 checked the delta against the code and concurred. It found that the report fields match the reporter's type. It also found that a reporter throw is contained by the evidence-only callers onHoldingEdge and onDeferral, so the lease path is never affected. openEpisode runs once per episode, never per tick, so there is no flood. There is no import cycle.

## Evidence pointers

See `upgrades/next/lease-lapse-deferred-role-restart.md` → Evidence, and the convergence report `docs/specs/reports/lease-lapse-deferred-role-restart-convergence.md`.

## Class-Closure Declaration (display-only mirror)

- **`defectClass`:** `unbounded-self-action` (the change modifies a self-triggered restart path).
- **`closure`:** `guard`.
- **`guardEvidence`:** ratchet `tests/unit/self-action-convergence.test.ts`, with the new `SELF_ACTION_CONTROLLERS` entry `role-restart-deferral` in `src/testing/selfActionRegistry.ts`.
  - **Control-loop edge:** a lease lapse demotes, the deferral either holds or hands back to the restart path, and a restart restarts the process.
  - **Steady-state bound:** under a lease that flaps for ever with no other holder, the real controller plus the real `decideRoleRestart` throttle emits at most one role restart per 15 minutes. That is the shipped path's own rate floor, since a deferral writes no request and no stamp.
  - **Settling brake:** the per-episode paused-time budget hands each flapping episode back to the restart path after one grace, and the durable `ROLE_RESTART_MIN_INTERVAL_MS` stamp, which survives the restart, bounds the rate.

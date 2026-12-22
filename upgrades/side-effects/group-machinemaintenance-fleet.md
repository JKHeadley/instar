# Side-Effects Review — Group: machine self-maintenance on for every agent

**Version / slug:** `group-machinemaintenance-fleet`

**Change class:** capability — ladder: entry: machineMaintenance

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Machine self-maintenance, watch-only, is on when `machineMaintenance.enabled` is missing; only an explicit `false` turns it off; its development-only list entry is removed; the wedge sampler, the enrolment offer, Restart now and the restart actuator stay on the development agent only | group-machinemaintenance-fleet.md | docs/specs/machine-self-maintenance.md (Maturation plan, fleet line); docs/specs/machine-self-maintenance-fleet.eli16.md; CMT-5605 |

This group has one member. It names its reviewer and records its decision points and rollback.

## Summary

Tier 1 declared, below the risk floor (fleet rollout signal): a revert, or `machineMaintenance.enabled: false` on one agent, fully undoes it; nothing is written to configs. Size: 16 files, about +600/-53, most of the added lines tests. Effort: three build passes (after the Operations holds f3f5b0fb and 6c665ea0), no spec review rounds; the parent spec is the converged, owner-approved design, and its fleet line is narrowed by the ruling named under Decision points.

## Decision points

- **Base:** 34ed650e. First published on 0bc0a600.
- **Re-cut, 2026-12-21.** The first full run (head 552e0385) failed one test, tests/unit/machine-maintenance-watch-only.test.ts, which finds its passage of server.ts by a section comment this change had renamed. That one comment line is back word for word; no other source, test or behaviour changed.
- **The parent spec's fleet precondition.** docs/specs/machine-self-maintenance.md (lines 641 and 652) keeps the fleet dark until Phase 5 and L1–L7: "No enrolment is offered and nothing restarts before then." L3, L6 and L7 (a real restart, phone enrolment, a real drain) have not run. This change is a NARROWER rollout than the spec's Phase 5: only the parts that read and record go to the fleet, which is what the ladder measured (rehearsal nights, opened-late rate). Everything that reaches the owner, a model or another process stays on the development agent, enforced in code by `machineCarePlan` (fleetScope.ts). Ruling: Chief of Staff, 2026-12-21 11:52 PT (message 62994db0): a fleet rollout of ONLY the parts that read and record, with no enrolment offer, no restart, no process signal, no owner notice, no model call and no spend reachable there, does not go against the fleet line, conditional on Operations seeing the resume path closed and the plan tested for fleet, development, false and throwaway. Throwaways stay excluded; Phase 5 with L1–L7 still stands before anything gated widens. Tier is Operations' call.
- **What stays dev-only, and why each.** The wedge sampler: one judge (model) call per new wedge condition, an owner notice when `wedgeRestart.dryRunNotice` is true, SIGCONT to frozen launches when `wedgeRestart.gentleResume` is `on`, and SIGKILL of its own leftover canary. The enrolment offer (a message to the owner). Restart now, the RestartActuator and the machine-care tap handler (a real restart). On the fleet `wedge` reads null and the enrolment and Restart now routes answer 503, as before.
- **What goes to the fleet.** DrainRehearsal (paper drain, `logs/machine-drain.jsonl`), the status and lock-state routes, PostRestartProof (local reads of the agent's own routes; it no longer records the host boot ledger on an agent without a wedge sampler, because only the host maintainer did that), and the browser sweep (dry-run; this build has no close path). None of them sends a message, calls a model, signals a process or spends money.
- **Shared host controls.** Skip, Unskip and Change window (dashboard, PIN-gated; owner phone, device-signed) write the controls every agent on the login shares. They are now refused centrally in DrainRehearsal unless the agent is a development agent with the master switch on, read on every write (`controlsWritable`, error `controls-not-here`, HTTP 409). A fleet agent only watches.
- **Browser sweep and the master switch.** The sweep read only `browserCare.enabled`; it now runs only while both that and `machineMaintenance.enabled` are on, read live (`browserCareSettingsUnderMaster`).
- **One registration function.** `registerMachineCare(plan, lazy builders, registry)` is the only place the rehearsal, the wedge sampler and the browser sweep are built, registered and started, and it returns whether the owner parts may be built. server.ts and the tests both use it; the tests drive it for fleet, explicit-true fleet, development, false and throwaway, with live disable and both control surfaces.
- **Explicit-true fleet agents.** A non-development agent with `machineMaintenance.enabled: true` set by hand previously got the enrolment offer, Restart now, the wedge sampler and the control writes; after this change it does not. That matches the parent spec's fleet line. No such agent is known.
- **Scope:** server wiring (switch + one build plan), `fleetScope.ts`, the development-only list, the guard manifest default, the ladder entry (`shippedOn`), the CapabilityIndex and config-type wording, two in-place CLAUDE.md sentence refreshes, and tests in all three tiers.

## Side-effects questions

1. **Over-block:** none. Nothing new refuses anything. A fleet agent that set `enabled: true` by hand before no longer gets the wedge sampler, the enrolment offer or Restart now; that matches the parent spec.
2. **Under-block:** a fleet agent's machine still cannot be enrolled, wedge-sampled or restarted from this feature; that is intended until L1–L7. No new cost on the fleet: no model call, no notice.
3. **Level of abstraction:** the decision sits where the parts are built (server wiring), in two pure functions so tests hold both sides.
4. **Signal vs authority:** the drain, lock reading, proof, wedge sampler and browser sweep are signals; none gains authority. The acting parts are not built on the fleet.
5. **Interactions:** several agents on one login now run the rehearsal; they already share the host drain record through HostMaintenanceStore with its lock. Only development agents run the wedge sampler, so only one of them can be host maintainer; a host with only fleet agents has no maintainer and records no host boot ledger, as before. Routes for the unbuilt parts answer 503 as they did on the fleet before.
6. **External surfaces:** no message to any person, no model call. New files on fleet hosts: `logs/machine-drain.jsonl`, `logs/machine-maintenance.jsonl` (post-restart proof rows), `logs/browser-care.jsonl` (bounded, rotated) and the host drain record under `~/.instar/host-maintenance/`.
7. **Multi-machine posture:** machine-local by design (each machine watches itself); `GET /machine-maintenance?scope=pool` is the merged read, unchanged.
8. **Rollback cost:** one agent: `machineMaintenance.enabled: false` (read live, no restart needed for the next tick). The fleet: revert the commit. An existing agent's CLAUDE.md keeps one refreshed sentence, so a lasting revert should reverse it too.

## Self-action

unbounded-self-action: none; none added. The RestartActuator and the wedge sampler's process signals are not built on the fleet. On the development agent nothing changes.

## Seen before

- **Searched:** open PRs touching machine maintenance (#3442, #3444, both 2026-11-18, lock continuity: different code, no shared lines), merged PRs on machineMaintenance (#2582, #2650), and the source history of src/monitoring/machineMaintenance and devGatedFeatures.ts (2026-12-21).
- **Found:** #4878 (2026-12-20) promoted queue pace the same way; #4915 (2026-12-21) kept green-PR merging's acting part on one agent while switching the default on. None found that promoted machine maintenance.
- **Differs:** the first change that turns machine maintenance on for the fleet.

## Second-pass review

**Reviewer:** Echo Ladder Operations, independent non-author. Revision 1 (94e4e5c3): HOLD f3f5b0fb, 2026-12-21 11:48 PT: the spec keeps the fleet dark until L1–L7; Tier 1 not concurred; gentleResume 'on' reached SIGCONT outside the dev-only block; the lifecycle test could not prove production exclusion; record the notices, model calls and explicit-true users; file count 14. Revision 2: the wedge sampler moved behind the dev-only plan, one build plan tested for fleet, development, false and throwaway, wiring pinned per acting dependency, record corrected. Revision 2: HOLD 6c665ea0, 11:52 PT: control writes from the fleet to shared host controls, the browser sweep ignoring the master switch, and a hand-installed test; Tier 1 sufficient once the read-only boundary holds and the rollout ruling is recorded. Revision 3: controls gated centrally, the sweep under the master switch, one registration function used by server.ts and the tests. **CONCUR**, Tier 1 for draft, 2026-12-21 11:58 PT (message ff362c81), on 09416f75 (tree 0b4576a2, bundle 329b682b): the registration function gates the acting parts, both control surfaces share the live write refusal, browser settings follow live disable; both holds resolved for the Chief's read-and-record scope. Static review; tests and full types come from the screen. No widening of Phase 5.

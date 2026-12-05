# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The self-action governor (watch-only on every machine) counted wrongly in four ways, which made its would-deny rate read 61% against its own ≤1% bar (CMT-2541):

- **Restart carry.** The pre-restart window count was a scalar added on top of the live bucket ring. It never aged while admissions kept arriving, was re-saved on every flush and grew after unclean exits (window counts near 1,000 on classes with zero admits). The snapshot now stores the bucket ring and rehydrate restores and ages it, so pre-restart admissions roll off on time. An old scalar snapshot is placed once in the current bucket. The unclean-exit pessimistic estimate and its non-zero floor are kept.
- **Observe self-feedback.** A would-denied action in observe mode was charged to the window and per-target map, so one over-ceiling moment kept later actions over it. Observe now counts only what enforce would admit; observe verdicts equal enforce verdicts for the same stream.
- **Age-kill per-session ceiling.** Raised from 5 to 12 per hour: kept sessions are legitimately re-asked once per back-off (6 an hour by default, up to 8 seen across restarts); the every-5-second flood (~720 an hour) is still bounded.
- **Per-target count was a lifetime count.** A per-target entry only reset after an hour with no charged hit, so a session re-asked every back-off for hours crossed any per-session ceiling eventually. The count now resets one window after its first hit ("at most N per target per window", as the policy table states); the window start survives a restart. A flood is still held to N per window.

Held evidence rows now carry `context.subMechanism`, and `bySubMechanism` survives a restart. The maturation ladder reads the would-deny rate over 7 days instead of 30, inside the evidence log's retention.

## What to Tell Your User

Nothing changes in what your agent does. A background safety check that watches the agent's own automatic actions was miscounting and calling normal activity excessive; it now counts correctly, and it still only watches.

## Summary of New Capabilities

- `GET /self-action-governor` window counts now show real values; would-deny rows in the evidence log name the limit they hit.

## Evidence

Live data 2026-11-20 to 2026-12-04 on one machine: 244 of 399 governor decisions were would-deny. All 192 age-kill would-denies came while the hourly total was under its ceiling (kept-session re-asks at up to 8 per hour against a ceiling of 5, plus restart carry); feedback-execute and isolated swap would-denies came from restart carry; the 2026-11-20 swap thrash (one swap every ~3 minutes for 70 minutes) is real and stays would-denied. Tests: tests/unit/self-action-governor-recalibration.test.ts (both sides of each boundary with the live shapes, unclean-restart ageing, legacy snapshot, backwards clock, observe-equals-enforce, demoted charging, two-hour flood bound, evidence sub-mechanism), plus the updated governor and snapshot unit files. Focused run on 2026-12-04: governor + snapshot + recalibration 58/58, convergence + ladders + MaturationLadder 1044/1044, token coverage 9/9, tsc clean.

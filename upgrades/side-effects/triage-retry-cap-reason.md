# Side-Effects Review — a spent re-check allowance is a cap stop only when nothing was decided

**Version / slug:** `triage-retry-cap-reason`
**Date:** `2026-12-08`
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** Scaling the Test Line, CONCUR (6346c3be)

## Summary of the change

CMT-2869. `FeedbackTriageService.runTick` (`src/feedback-factory/triage/FeedbackTriageService.ts`) skips re-triage batches once the `retriage` sub-cap is spent, so fresh reports are not starved (#4392). After the loop it set `out.reason ??= 'call-cap-reached'` whenever any batch was skipped. That reason becomes the tick row's `stopReason`, which `classifyTickRow` in `src/monitoring/QueuePace.ts` (`CAP_STOPS`) reads as a cap refusal and `QueuePaceTuner` (`STEP_DOWN_STOPS`) reads as a reason to step the extra-run pace down. A tick that decided fresh reports was therefore counted as capped.

The fix is one condition: the skipped-sub-cap reason is set only when `out.decided === 0`. The real daily-limit path (`reserveCall` refused, line 414) is unchanged.

## Decision-point inventory

One existing signal changes meaning slightly: the tick stop reason `call-cap-reached` from a spent re-triage sub-cap. No gate, refusal or authority is added.

## 1. Over-block

None. Fewer ticks are labelled capped, so the pace tuner steps down less often, only for ticks that did real work.

## 2. Under-block

A tick that skipped re-triage, made fresh calls, but whose rows were all not applied (`decided === 0`) still reports `call-cap-reached`, as before. A tick that decided fresh work while re-triage stayed blocked reports no reason; the queued re-triage rows stay queued and are retried when the sub-cap resets, as before.

## 3. Level-of-abstraction fit

The fault is in how the producer labels its own tick, so it is fixed there. The readers (`QueuePace`, `QueuePaceTuner`, the job script's `SELF_MANAGED` list) keep their sets unchanged.

## 4. Signal vs authority compliance

The stop reason is a signal the tuner reads; this makes the signal true. No authority changes.

## 4b. Judgment-point check

No judgment point.

## 5. Interactions

- `QueuePace.classifyTickRow`: such ticks now read as normal runs, which clear earlier refusals, matching what happened.
- `QueuePaceTuner`: no step-down on these ticks.
- `feedback-factory-triage.mjs` job script: a tick with no reason is a plain success; `call-cap-reached` was in `SELF_MANAGED` (no alarm), so no alarm changes.
- `result` (`succeeded` / `degraded`) was already driven by `decided` and is unchanged.

## 6. External surfaces

None: no route, config or format change. The `last_tick` meta and pace rows carry a null stop reason in the case above.

## 7. Multi-machine posture

Per-owner tick logic; no replication change.

## 8. Rollback cost

Revert the one line. No state to undo.

## Second-pass review

**Reviewer:** Scaling the Test Line (CONCUR, message 6346c3be, 22:19 8 Dec, harm-only, one round). It checked that the daily call-limit refusal path is unchanged and that productive ticks are no longer counted as capped.

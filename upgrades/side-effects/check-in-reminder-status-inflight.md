# Side-Effects Review — The check-in reminder status says when a pass is running

**Version / slug:** `check-in-reminder-status-inflight`
**Date:** `2026-12-05`
**Author:** `echo (session echo-gap-fixes-ladder-pr, for Gap Fixes Go Live defect 11)`
**Second-pass reviewer:** `independent reviewer subagent (see Second-pass review)`
**Change class:** `Change class: correction — corrects: observed: a check-in reminder status read during the first live pass on 2026-12-05 showed the previous practice result beside the new tick time, read as still in practice — surface: the reminder status now says a pass is running and stamps each result with its own start and finish times`

## Summary of the change

Tier 1 (small, reversible, status-only). `src/monitoring/CheckInReminderTicker.ts`: `runAndRecord` records when each pass started and finished; `status()` returns `lastReport` with `startedAt` and `finishedAt`, plus `inFlight` and `inFlightSince` from the existing single-flight promise. Tests: `tests/unit/check-in-reminder-ticker.test.ts` (the 5 December sequence with an injected clock; a route pass is stamped the same way) and `tests/integration/check-in-reminder-routes.test.ts` (the fields on the read route). Release note `upgrades/next/check-in-reminder-status-inflight.md`, overview `docs/specs/check-in-reminder-status-inflight.eli16.md`. Proportion: Tier 1, about 30 lines of code and 60 of tests, no spec rounds, first commit attempt.

## Decision-point inventory

No decision-point surface. The status is read-only reporting; tick skipping, stall handling, sending and the ledger are unchanged.

---

## 1. Over-block

No block/allow surface — over-block not applicable.

## 2. Under-block

No block/allow surface — under-block not applicable. Remaining confusion: a reader that ignores the new fields can still pair `lastTickAt` with an older report; the field comment on `lastReport` says to read `inFlight` first.

## 3. Level-of-abstraction fit

Right layer: the ticker owns the single-flight promise and the report, so it is the only place that knows whether a pass is running. No new state beyond two timestamps.

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface.

## 4b. Judgment-point check

No new static heuristic at a competing-signals decision point.

## 5. Interactions

- Shadowing / double-fire: none; `tick()` and `pass()` behave as before.
- Races: `inFlight` is read from the same promise the single-flight check uses, so it is true exactly while a pass the ticker started (or a route started) is running. `inFlightSince` and the report's `startedAt` are one timestamp taken in `pass()`, so equal values mean the report belongs to the running pass (true briefly while a pass that gave up raises its undelivered notice).
- The pass ledger (`check-in-reminder-tick.jsonl`) is unchanged.

## 6. External surfaces

`GET /commitments/check-in-reminder` gains additive fields under `tick` (`lastReport.startedAt`, `lastReport.finishedAt`, `inFlight`, `inFlightSince`). Existing fields keep their names and meaning; the only reader is that route. No operator-facing actions — operator surface not applicable.

## 6b. Operator-surface quality

No operator surface — not applicable.

## 6c. Delight the user

- Screenshots: no visible change — a JSON status route gains fields; no dashboard file is touched.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design, unchanged: the ticker runs on the machine that serves the reminder and its status describes that machine's passes (the existing posture of this route). No notices, no durable state, no URLs. Status surfaces: none of `/status`, `/health`, `/capabilities`, `/channels` change.

## 8. Rollback cost

Pure code revert; the added fields disappear. No persistent state.

---

## Conclusion

Small, additive correction to a status read; clear to ship once the reviewer and the focused run agree.

---

## Second-pass review (if required)

**Reviewer:** independent reviewer subagent (fresh Claude, opus), given the diff and the 5 December context.
**Independent read of the artifact: concur.** One should-fix taken: the start time is now taken once in `pass()`, so `inFlightSince` and the report's `startedAt` agree exactly (it was a few milliseconds apart). Nits taken: the `inFlight` comment now notes the brief window while the undelivered notice is raised; a test asserts the start is stamped before work that moves the clock. Change class line judged right (parses as a correction with observed evidence; no switched-off key changes).

---

## Evidence pointers

- Trace of the 5 December case: Studio `.instar/logs/check-in-reminder-tick.jsonl` rows 23:07:28Z (dry run) and 23:12:57Z (live, sent 5, failed 1).

---

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable.

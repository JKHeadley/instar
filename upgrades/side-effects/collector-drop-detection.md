# Side-Effects Review — telemetry collector drop/gap detection and adjacent-day comparison

**Version / slug:** `collector-drop-detection`
**Date:** `2026-12-02`
**Author:** `Dawn (self-repair session, dawn-macbook)`
**Second-pass reviewer:** `not required`

## Summary of the change

Tier 1. Two files: scripts/collect-metrics.py and its tests (scripts/tests/test_collect_metrics_changes.py), about 270 lines of script and 500 of tests. It carries two commits. The first is e95fa7dfd from branch dawn/prop-instar-collector-drop-detection, which was marked shipped on 2026-10-24 but never reached main; it adds drop and gap detection, structured change notes, the summary rendering and the None-safe formatting. The second fixes the spike comparison and the week-ago trend so neither compares non-adjacent days after a missed run. Effort: no spec rounds (Tier 1); the cherry-pick applied cleanly because collect-metrics.py had not changed on main since 2026-10-20.

## Decision-point inventory

The only decisions are whether to record a change note and whether the maintainer script sends a Telegram alert. Neither gates any agent behavior.

## 1. Over-block

No issue identified. Nothing is blocked. The closest analogue is a false alert: trailing and leading zeros are excluded from gaps for that reason, and the spike now skips when the adjacent day is missing.

## 2. Under-block

A drop that happens across a missed run still compares against the previous run's week rather than the week exactly seven days earlier; the week trend field now gives the exact figure for a reader to use. A gap of a single zero day is not reported (GAP_MIN_CONSECUTIVE = 2) by design.

## 3. Level-of-abstraction fit

Right layer: the collector is the only place that has both the fresh npm window and the history. No other instar component reads these numbers.

## 4. Signal vs authority compliance

Signal only. The script records notes and may send a message to the maintainers; it holds no blocking authority.

## 4b. Judgment-point check (Judgment Within Floors standard)

The thresholds (0.6 for a drop, 2.0 for a spike, two consecutive days for a gap) are fixed heuristics on a maintainer metrics script, not a competing-signals decision point for an agent. No judgment point is needed.

## 5. Interactions

The stale check no longer returns before the drop and gap checks, so a stale run can now report a drop or gap; it still skips the spike. Consumers outside instar that parsed change_notes as strings will now receive objects; the one known consumer (the portal's instar-metrics job) documents the object/kind contract already.

## 6. External surfaces

The telemetry.jsonl rows gain object-shaped change_notes and two trend fields (npm_week_prev_end_date, and an exact npm_week_prev). The Telegram spike alert now names both dates instead of "Previous 24h". Nothing ships to agents: scripts/ is not in the published package's runtime.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: the collector runs on one machine with a local history file. No replication needed.

## 8. Rollback cost

A git revert of the two commits. History rows written in the new shape remain readable; no migration.

## Conclusion

Low-risk, signal-only maintainer tooling fix; revert fully undoes it.

# Side-Effects Review — the resume heartbeat probe deadline can be lengthened by a test

**Version / slug:** `resume-probe-deadline`

**Change class:** correction — corrects: observed: on the 12 Dec 2026 Studio main check, resume-heartbeat-health-concurrency failed its first pass with "expected 20 to be 25" because the fixed 400 ms probe deadline aborted the async archive scan at 20 of 25 folders on a loaded machine — surface: runResumeHeartbeatTick deps

## Summary of the change

- `src/core/ResumeHeartbeat.ts`: `ResumeHeartbeatDeps` gains an optional `probeDeadlineMs`. `boundedProbe` uses it in place of the 400 ms constant when given. Production callers do not pass it, so they keep 400 ms.
- `tests/integration/resume-heartbeat-health-concurrency.test.ts`: the test's tick passes `probeDeadlineMs: waitDeadlineMs(400)` (load-scaled, capped below the test's own limit).

Harm prevented: a first-pass failure on a loaded test machine, which costs a retry and the time of a re-run.

## Decision points
- **Bounded by the existing pass deadline:** every tick still ends at the unchanged 2 s pass deadline (`AbortSignal.timeout(PASS_DEADLINE_MS)`), so a longer probe can never outlive the pass, under the full-run config (120 s) or the push config (10 s). This meets the rule that a stretched window must never outlive its test.
- **Timing change:** this changes test timing, so it is double-screened (full-run config and push config).
- **The /health and event-loop assertions are unchanged:** they measure separately from the probe deadline.
- **A lookup already issued can finish after cancellation:** the native filesystem request keeps its slot until it settles, but its late result cannot refresh the mapping (Scaling's read).

## Self-action
unbounded-self-action: closed. No new action.

## Signal vs authority
No change.

## Multi-machine posture
None: test-only setting; production unchanged.

## Rollback cost
Revert the commit.

## Seen before

Searched: PROBE_DEADLINE_MS | probe deadline | waitDeadlineMs (src/core, tests, this week's cars)
Found: today's load-scale-windows car (stretched test windows, bounded by the per-test limit)
Differs: this one lengthens a production deadline only through an optional test setting, bounded by the pass deadline.

## Second-pass review

**Reviewer:** Scaling the Test Line, an independent session that wrote none of this change, 12 Dec 2026 18:35 PT: CONCUR on exact tree 44715293 for both timing screens.

> The production caller omits the override and keeps 400 ms. The test defaults to 1,200 ms. The two-second pass signal cancels the wait even at higher scales. The 25-directory requirement, cache assertions and both 500 ms responsiveness limits remain intact.

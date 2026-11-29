# Side-Effects Review — bounded failure backoff for the conversation embedding feeder

**Version / slug:** `embed-feeder-failure-backoff`
**Date:** `2026-11-29`
**Author:** `Echo`
**Second-pass reviewer:** `independent reviewer subagent (see below)`

## Summary of the change

On 2026-11-23 the M5 logged 577 model-download failures in 97 minutes (09:57–11:34 UTC): `ConversationEmbeddingFeeder.start()` scheduled the next tick at the fixed `TICK_MS` (10 s) whether or not the last tick threw, and reported every failed tick to the DegradationReporter.

Fix (`src/memory/ConversationEmbeddingIndex.ts`): a new `noteTickResult()` decides the next wait from what the last tick did. A thrown tick increments a consecutive-failure count and doubles the wait (20 s, 40 s, … capped at `FAILURE_BACKOFF_MAX_MS` = 10 minutes). Only a tick that really ran (`ran: true`) resets it to `TICK_MS`. A skipped tick (`off`, `no-model`, `load`, `closed`, `busy-tick`) keeps the current wait and count, so a load skip during a failure run never restarts the 10 s cadence (Machine Stewardship's requirement, message 1727ed82). Reports: once on the first failure, once when the wait reaches the cap, and once on recovery. `backoff` is internal state, read by tests. A generation counter makes a stop() then start() during a running tick leave one timer chain (an older pre-existing race, fixed while here), and a throwing reporter can no longer change the wait.

No configuration or operational setting changes. `tick()` itself is unchanged; a direct `tick()` call (tests, a deliberate catch-up) is unaffected.

## Decision-point inventory

- Next-tick delay after a tick: was always `TICK_MS`; now `TICK_MS` unless a failure run is active.
- Report on a failed tick: was every tick; now first failure, reaching the cap, and recovery.

## 1. Over-block

The feeder can only run less often while failing. Worst case, a machine whose model recovers waits up to 10 minutes before the next try, so new messages become searchable by meaning up to 10 minutes later. Keyword search is unaffected.

## 2. Under-block

Not a gate. A persistent failure still reports twice and keeps retrying every 10 minutes forever, so it is never silently abandoned.

## 3. Level-of-abstraction fit

The retry cadence lives in the feeder's own loop, where the 10 s cadence already lived; no new module.

## 4. Signal vs authority compliance

No authority. It changes only how often a background indexer retries and how often it reports.

## 4b. Judgment-point check

No LLM or judgment point.

## 5. Interactions

The DegradationReporter receives fewer rows and one new `ConversationEmbeddings.tick.recovered` row. The busy-machine gate is unchanged and now cannot reset an active backoff.

## 6. External surfaces

None: no route, config key or user message changes.

## 7. Multi-machine posture

Per machine: each server's feeder backs off on its own. Nothing replicates.

## 8. Rollback cost

Revert the one source file; no state or migration.

## Conclusion

Smallest fix for the reported class. Ship.

## Second-pass review (if required)

**Reviewer:** independent reviewer subagent, 2026-11-29 09:13 PT
**Independent read of the artifact: concur**

The reviewer re-ran the unit file through the shared heavy-job wrapper (21/21) and confirmed the doubling (20 s to 600 s from the 6th failure, cap report exactly once), that all five skip reasons keep the backoff, unchanged behaviour when nothing fails, and that stop() during a tick does not reschedule. Four low findings, all fixed before commit: (1) a pre-existing stop()/start() race during a running tick left two timer chains, now closed with a generation counter and a test; (2) a throwing reporter could leave the wait unchanged, now the wait is computed before reporting and the report is guarded; (3) the `backoff` comment and this file overstated it as a status reader, both reworded; (4) the recovery test now proves the next tick fires 10 s later.

## Evidence pointers

- `tests/unit/conversation-meaning-search.test.ts`, "the feeder after failed ticks (bounded backoff)": cold failure, doubling to the cap with bounded reports, skip-keeps-backoff with reset only on a real run, and the real background loop under fake timers (no tick at 10 s after a failure, recovery to 10 s with one recovery report).
- `tests/unit/SqliteRegistry-wiring.test.ts` and `tests/integration/conversation-search.test.ts` (other importers) re-run on the change.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable (a code defect in a retry loop; the new tests are the regression guard).

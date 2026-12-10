# Side-effects review — bounded per-file test timing summaries

**Tier:** 1. Narrow local diagnostic logging; a revert fully removes the behavior.
**Summary:** When a complete lane succeeds, the existing Local Verify run log receives a maximum of twenty safe relative test paths and their parsed file durations. Each run folder also receives exactly one non-blocking host sample with CPU busy percentage (from a 30-second CPU-tick delta), free/total bytes on the verify volume, and verifier-process memory. No verdict, execution, selection, worker, or placement behavior changes.
**Change class:** `Change class: no-behaviour-change — adds bounded diagnostic fields to local verifier logs without changing which checks run or whether a change passes`

## Decision-point inventory
No decision point is added or changed. The helper summarizes an already parsed report; it has no authority over the run outcome.

## 1. Over-block
Not applicable. Nothing is blocked, rejected, or filtered from running.

## 2. Under-block
The instrumentation does not make slow tests faster. It skips incomplete/failed lanes and mixed local/peer counting lanes because those are not a clean successful local sample. If a report path is absolute, malformed, too long, or outside `tests/`, that row is omitted. The `measuredFiles` count reveals when fewer than all files had a safe duration. Host swap, available memory, server memory, and session count are recorded as unknown rather than queried through a slow system or process-table command; this means the sample cannot distinguish those pressures yet.

## 3. Level-of-abstraction fit
The report parser already extracts file durations and the orchestrator already owns run-log events. A pure summary helper in `laneReport.ts` and one call at the successful-lane boundary are the narrowest existing seams.

## 4. Signal vs authority compliance
The event is a signal for later performance analysis. It never changes a gate or chooses a run action.

## 4b. Judgment-point check
No contextual judgment is added. The summary only reports measured milliseconds for parsed paths.

## 5. Interactions
The new lane event is bounded to twenty paths and uses the existing run log. It may appear beside the aggregate `unit-wall-factor` event. It omits counting lanes because their result can include measurements from a peer without source attribution. A successful lane after an isolation retry is marked `includesIsolationRerun` so its sample is not mistaken for an untouched first attempt. The separate per-run sample runs once, 30 seconds after the first lane starts, and reads CPU ticks, filesystem capacity, and the verifier's own memory without spawning a command. If the run ends sooner, cleanup records one sample with CPU unknown. The timer does not hold the process open.

## 6. External surfaces
No API, user message, URL, or UI changes. The local run log gains one event per complete successful non-counting lane and exactly one `run-load-sample` event per run folder. The lane event contains test file paths and elapsed milliseconds only; it contains no test output, test names, source content, or absolute host paths. The load event contains only machine-wide CPU ticks summarized as a percentage, verify-volume capacity, and the verifier process's own RSS/external memory; host machine paths and process/session identities are not included.

## 6b. Operator-surface quality
No operator surface — not applicable.

## 6c. Delight the user
No screen changes — not applicable.

## 7. Multi-machine posture
Machine-local by design: each verifier records measurements from its own successful lane and one host sample for its run folder. No durable shared state is added and no cross-machine merge is needed. The feature emits no user-facing notices, holds no state across topic transfers, and generates no URLs. No status surface changes.

## 8. Rollback cost
Revert the code change. There is no migration or state repair. New log events are additive and older readers may ignore them; the existing run log remains parseable JSONL.

## Conclusion
The change adds bounded, path-safe lane diagnostics and one non-blocking resource sample per run. It cannot change whether work runs or passes. Coverage is added for successful ranking, failed/incomplete and unsafe-path cases, one-sample behavior, and an unknown CPU window. Tests were not run for this draft; a Mini screen is still required before landing.

## Second-pass review (if required)
**Reviewer:** /root/review_red_main_r2 (non-author)
**Independent read of the artifact: concur**

CONCUR. The added records are bounded, local diagnostics and do not alter the verify result or its scheduling.

**Reviewer:** /root/unit_lane_partition_car3/unit_lane_partition_review (non-author)
**Exact-tree follow-up:** CONCUR on the stacked tree `c7e367d50b8035fa6fcffae2c2a652b27f5f657b`. The `RunLoadSample` index signature resolves the `Record<string, unknown>` logging callback type error; it is erased at runtime and introduces no behavior change.

## Evidence pointers
- `src/localVerify/laneReport.ts`: existing parsed per-file `ms` field and new bounded summary.
- `src/localVerify/orchestrator.ts`: successful lane event emission.
- `tests/unit/localVerify/laneReport.test.ts` and `tests/unit/localVerify/runLoadSample.test.ts`: positive and negative cases (not executed).

## Class-Closure Declaration
No agent-authored-artifact defect — not applicable.

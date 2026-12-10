# Side-effects review — configurable Local Verify unit parts

**Tier:** 1. Reversible, opt-in performance change; absent configuration keeps one parallel unit process; an existing serial first-part prelude is unchanged.
**Summary:** `monitoring.localVerify.laneShards.unitParts` can split the trusted unit inventory into up to four parallel Vitest processes. Each file is assigned to exactly one part. When likely-failing-first is active, the setting counts the parallel rest processes; its existing serial first-part prelude stays unchanged. The existing lane report join and run predicate still decide the verdict.
**Change class:** `Change class: opt-in scheduling change — execution placement changes only when a machine explicitly configures unitParts; the default remains one process`

## Decision-point inventory

- `partitionFiles` decides which unit process receives each file. It uses the trusted inventory and groups any paths that Vitest's substring filters could match together. Recorded durations only balance load. This has no authority to omit tests or change the verdict.
- The existing run predicate remains authoritative. Each part uses the current runner, environment, deadline, reporter, per-process temporary directories and cleanup. Reports are joined; duplicate files make the report untrusted, missing files fail inventory completeness, and any part's non-zero exit or surviving test failures remain failures under the existing isolation-retry rules.

## 1. Over-block

A test that relies on another unit file having run earlier in the same process may behave differently when `unitParts` is greater than one. That is limited to machines that opt in. Existing isolation retries can still clear eligible transient failures; persistent order dependence remains visible as a failure. The absent setting and the value `1` retain one parallel rest process; the existing serial first-part prelude remains separate and unchanged.

## 2. Under-block

The pure partitioner guarantees the inventory is distributed once, but a production-only Vitest/global-setup interaction could still fail when multiple unit processes start together. The existing build global setup and runner-bound setup are unchanged and execute through the same configuration. The focused suite must exercise assignment, full report coverage, and a red part on an allowed screen before this change is considered verified. `unitParts` is capped at four; a machine can still create more host load by combining it with a high `unitWorkers` value.

## 3. Level-of-abstraction fit

Partitioning belongs beside the existing duration-based shard planner, and process dispatch belongs in the Local Verify orchestrator that already owns lane processes, temporary directories, reports and deadlines. The coordinator reads the existing per-machine `laneShards` setting and passes only validated values to the trusted run child.

## 4. Signal vs authority compliance

This follows [the signal-vs-authority principle](../../docs/signal-vs-authority.md). The plan is a scheduling hint derived from trusted inventory and local timing data. It never controls whether a file is selected or whether a run passes. The existing joined reports and run predicate retain authority.

## 5. Interactions

- Unit part reports use the existing `mergeParts`, failure capture, isolation retry, lane deadline, file-duration update and final evidence paths. The existing exact task-update timeout recovery still applies: complete clean reports from all parts must cover the inventory, then one full-lane confirmation retry runs within the same deadline.
- Each part gets the existing run environment plus its own `TMPDIR` and `TMUX_TMPDIR`; the configured unit worker value continues to reach every unit process. The existing `unit-wall-factor.workers` field keeps its per-process meaning; opted-in multi-part runs add a `parts` count, and the factor calculation accounts for both values.
- For likely-failing-first, the serial first process runs before the configured number of parallel rest processes. Its selected files are excluded from the rest and the union still covers each inventoried file once.
- Borrowed-helper planning uses the same unit partition helper for its balanced-part calculation and process plan.
- Unit global setup and cleanup configuration is not changed. Each process still invokes the existing Vitest config, whose setup code already protects shared build work with its lock.
- The setting is machine-local within the existing `laneShards` config. Small-peer calibration runs keep their existing trial-specific lane settings and do not inherit `unitParts`, so calibration remains comparable.

## 6. External surfaces

The only new operator setting is `monitoring.localVerify.laneShards.unitParts` (integer 1..4). It is read with the existing live lane-shard settings. Missing, invalid, or out-of-range values use one process. No API, record schema, user notice, or durable shared data is added. The run log adds a bounded `unit-parts-plan` event when more than one part is configured; it names the effective count and plan status, not test output.

## 7. Multi-machine posture

Machine-local by design. Each machine reads its own setting and duration history; the setting does not replicate to peers, and a peer run uses that peer machine's configuration. The test inventory is still computed by the trusted verifier and is not exchanged as authority.

## 8. Rollback cost

Set `monitoring.localVerify.laneShards.unitParts` to `1` (or remove it) and the next run uses the existing single-process unit lane. Reverting the change removes the setting's effect without a data migration; no durable state needs repair.

## Conclusion

This is an opt-in process-placement change. A machine stays on one parallel unit process unless configured otherwise; the existing serial first-part prelude remains unchanged. The verifier continues to run and account for the complete unit inventory, and it retains the existing verdict rules.

## Evidence

Focused checks are prepared for `partitionFiles`, the LocalVerifyService setting path, exact end-to-end assignment, a failing part, and a first-part run followed by two rest parts. Per the run-placement instruction, no tests were run on Studio. Run the commands recorded in the handoff after the independent exact-tree review.

## Second-pass review

The implementation was independently reviewed and concurred at `d16b5818bfa77a112736bea7e479451e6785de2e`. A follow-up review of the updated combined tree also concurred at `c7e367d50b8035fa6fcffae2c2a652b27f5f657b`.

**Reviewer:** /root/unit_lane_partition_car3/unit_lane_partition_review (non-author) CONCUR
The same reviewer completed a final wording follow-up and concurred on `c3dde681f2bfa32f9e04bf1b5e99fdf8728d3de5`; the migration line now matches the tested "defaulting to 1" wording.
The migration/template parity wording was checked once more on `f48824510c4c60878bd12eb45d944c53bd02adcc`; all asserted phrases match in the template and migration line.

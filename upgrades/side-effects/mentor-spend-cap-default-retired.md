# Side-Effects Review — retired mentor spend cap stops being re-added

**Version / slug:** `mentor-spend-cap-default-retired`
**Date:** `2026-12-08`
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** `Increasing Throughput (harm-only pass)`

## Summary of the change

CMT-2936. `migrateRetireDeadMentorConfig` (PostUpdateMigrator) deletes `mentor.dailySpendCapUsd` and records the marker `mentor-dailySpendCapUsd-retire-v1`. `migrateConfig` runs before it on every update and applies `getMigrationDefaults()` add-missing; those defaults still carried `mentor.dailySpendCapUsd: 0.5` (`src/config/ConfigDefaults.ts`). On the first update the field was added then deleted; on every update after that it was added and the marker skipped the deletion, so it stayed.

The fix:
- The default line in ConfigDefaults is replaced by a one-line comment (same line count, so the line-pinned map in `tests/unit/lint-dev-agent-dark-gate.test.ts` is unchanged).
- The migration marker becomes `mentor-dailySpendCapUsd-retire-v2`, so agents already marked v1 get one sweep of the restored copy.

## Decision-point inventory

None. No gate, refusal or judgment is added or changed.

## 1. Over-block

None: nothing blocks.

## 2. Under-block

None: nothing blocks.

## 3. Level-of-abstraction fit

The fault was a stale default; the fix removes it where it lives. The marker bump is the existing migration's own idempotency mechanism.

## 4. Signal vs authority compliance

Not applicable: no authority is involved.

## 4b. Judgment-point check

No judgment point.

## 5. Interactions

**Readers.** No code reads `mentor.dailySpendCapUsd` from config. `MentorConfig.dailySpendCapUsd` and `DEFAULT_MENTOR_CONFIG` in `src/scheduler/MentorOnboardingRunner.ts` are in-memory only, read by nothing, and never written to disk; they are left as they are. `IntelligenceCallQueuePolicy.dailySpendCapUsd` is an unrelated field of the same name.

**Second sweep output.** An agent carrying the restored 0.5 gets one `upgraded` line ("retired (was default 0.5 ...)"). An operator who set a non-default value after the v1 sweep gets the existing REVIEW line once more, which is correct: the value is still not enforced.

**Fresh installs.** `getInitDefaults` shares the same list, so new agents no longer get the field at all.

## 6. External surfaces

The agent's `config.json` loses one dead key on update. No route or format changes.

## 7. Multi-machine posture

Each machine migrates its own config file; the change is the same on every machine.

## 8. Rollback cost

Revert the PR. A reverted build would re-add the 0.5 default on the next update, which is the current behaviour and harmless.

## Second-pass review

**Reviewer:** Increasing Throughput (CONCUR, message 757d758f, 21:30 8 Dec, harm-only).
It checked that no caller loses a spend cap: no code reads the config key, so removing it changes no limit.

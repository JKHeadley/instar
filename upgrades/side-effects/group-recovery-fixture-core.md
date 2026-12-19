# Side-Effects Review — Group: Smaller Recovery Installation Fixtures

**Version / slug:** group-recovery-fixture-core

**Change class:** capability — ladder: not applicable: no config flag, only recovery installation test fixtures and their checks change

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Smaller Recovery Installation Fixtures | recovery-fixture-core.md | Studio focused tests. Receipt in the pull request description. |

## Decision points

All existing assertions remain in the control, refusal, update and general installation suites. The new unit suite checks both script roots, the complete recovery directory, re-exports, nested dependencies, cycles, exclusion of unrelated core files, isolation between copies, changed inputs and failure on a missing dependency.

## Self-action

The helper stages each module once per fixture and schedules no retries.

## Signal vs authority

Missing modules fail setup. All runtime checks remain in effect.

## Multi-machine posture

Each worker reads its own build and writes private copies.

## Rollback cost

Revert this test-only change to copy the entire core directory again. No setting or migration is involved.

## Seen before

- **Searched:** Recovery installation fixture changes in the side-effects records.
- **Found:** 2026-12-12 (recovery-fixture-setup, #4663).
- **Differs:** The earlier change reuses a verified runtime slot for identical inputs within a file. This change reduces the input files copied before the slot is built or reused.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. Verified all 38 runtime files by content and checked that the four suites keep their slot and assertion paths. Source review only.

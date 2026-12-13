# Side-Effects Review — Reclaim child test fixture without Git background maintenance

**Version / slug:** `quarantine-group-1`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: the reclaim child test failed at random when Git's background maintenance raced the per-test fixture copy — surface: the test's own throwaway Git repositories only`

Tier 1, test-only change. Tests are written but not run by the author; the coordinator owns the test slots.

## Summary of the change

tests/unit/agent-worktree-reclaim-child.test.ts sets gc.auto to 0 and maintenance.auto to false in the shared fixture repository before its first commit, and in the separate foreign repository one test builds. Every per-test copy of the fixture inherits the setting through the copied .git/config. No source file changes.

## Decision-point inventory

- Test fixture setup — modify — two repository-local Git settings; no product decision point is touched.

## 1. Over-block

None. The settings only stop Git from starting background housekeeping in throwaway repositories with a handful of objects, where it has no work to do.

## 2. Under-block

The test still drives real git worktree add, commit, prune and the real trash delete. Nothing it asserted is skipped or weakened.

## 3. Level-of-abstraction fit

The race lives in the fixture, so the fix lives in the fixture. The product code under test is unchanged.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — test-only change; no signal or authority path changes.

## 4b. Judgment-point check

No judgment point is added.

## 5. Interactions

The settings are repository-local to the temporary repositories under the run's temporary folder. They do not touch the user's global Git config or any other test.

## 6. External surfaces

None.

## 7. Multi-machine posture

Machine-independent: each test run creates its own repositories.

## 8. Rollback cost

Revert the two-line additions. No state or migration.

## Conclusion

A smallest-possible fixture change that removes the observed setup race, matching the guard two other tests already use.

## Second-pass review

pending

# Side-Effects Review — Needs-you PR 4178: two repo checks after merging main

Tier 1. Two files, 5 lines added and 3 removed. Effort: no spec review rounds; one commit attempt so far. The Local Verify run of PR 4178 head 945ae2f2, against main d3504d3f, failed on exactly two files. Both are repository-wide checks that count things across the source tree, so they broke because both sides added one counted item.

## Summary of the change

1. `src/core/WorkBoardService.ts`: the `@silent-fallback-ok` marker for the fence catch in the guarded emit moves from the line above the `catch` into the `catch` itself. The no-silent-fallbacks scanner reads from the catch line down, so the marker on the line above was never seen, and the catch counted as a silent fallback. On this branch alone the count stayed at the 493 baseline. Merged with main, which added one more in `routes.ts` (#4206), it reached 494. Behavior is unchanged: a fence that throws still refuses the write as `fence-unreadable`.
2. `tests/unit/project-momentum-wiring.test.ts`: the expected number of `foldProjectCheckState(` calls in `ChiefOfStaffLoop.ts` goes from 9 to 10. The tenth is this PR's `currentWait`. The same test's second assertion, that every fold goes through `this.stateCfg(cfg, …)`, still holds (10 of 10 on the merged tree). So the invariant the test guards, one pacing helper for every fold, is kept, not loosened.

Checked by reading the merged tree (main d3504d3f merged with this change), without a test run: scanner logic gives 493 (baseline 493), and folds are 10 of 10 through `stateCfg`.

## Decision-point inventory

None. One comment moves inside a catch, and one test constant changes. No gate, filter or authority changes.

## 1. Over-block

No issue identified: nothing blocks anything.

## 2. Under-block

The ratchet sits at exactly the baseline on the merged tree, so the next PR that adds a silent catch will fail it, as intended.

## 3. Level-of-abstraction fit

Fine. The fence catch is fail-closed: unknown means refuse. So it is a genuine `@silent-fallback-ok` case, and the marker belongs where the scanner looks. Raising the baseline instead would loosen the ratchet, which its own comment forbids.

## 4. Signal vs authority compliance

Not applicable: there is no decision logic. The catch's refusal is unchanged.

## 5. Interactions

None. The fold-count test is a source-text check, and the new count matches the source.

## 6. External surfaces

None.

## 6b. Operator-surface quality

None: no operator-visible change.

## 6c. Delight the user

No user surface.

## 7. Multi-machine posture

Not applicable: no runtime state.

## 8. Rollback cost

A revert of this commit. No state or migration.

## Conclusion

Safe, documentation-level change that restores two repository checks after the merge with main.

## Second-pass review (if required)

Not required: no gate, sentinel, session lifecycle or messaging decision changes.

## Evidence pointers

Local Verify record: PR 4178, head 945ae2f2, base d3504d3f. Unit lane: 80077 passed, 2 failed, in tests/unit/no-silent-fallbacks.test.ts and tests/unit/project-momentum-wiring.test.ts. Integration lane: 8389 passed, 0 failed. E2E lane: 4512 passed, 0 failed.

## Class-Closure Declaration (display-only mirror)

No class declared: no self-action, loop or notification surface is touched.

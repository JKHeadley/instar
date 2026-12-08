# Side-Effects Review — Flaky main receipt test fixture scope

**Version / slug:** `local-verify-flaky-retry-fixture-scope`
**Date:** `2026-12-08`
**Author:** `echo / Scaling`
**Second-pass reviewer:** `not required for this Tier 1 test-only correction`
**Change class:** correction — corrects: a regression test calling helpers outside its describe/setup scope — surface: no user-visible product behavior; the test can now reach its intended assertions

## Summary of the change

This changes only `tests/unit/localVerify/LocalVerifyService.test.ts`. The flaky-retried main-result test now takes the state directory from its own setup result and drops an input assertion that depended on a helper defined in a different test group. The test continues to assert that the flaky result does not reset the local baseline, does not change equal-tree credits, and does not write reusable full evidence. No production files or decision rules change.

## Decision-point inventory

No production decision point is changed. The test exercises the existing decision that only eligible local main greens can reset the baseline and create reusable full evidence.

## 1. Over-block

No block/allow behavior is changed; over-block is not applicable.

## 2. Under-block

The test still asserts that restart launches another verification job, but it no longer reads that job's input to assert its kind and head. That is a small reduction in this test's direct specificity. Existing neighboring tests assert main kind and head; the behavior under test here is refusal to reuse flaky evidence. The test does not claim that every possible malformed job input is covered.

## 3. Level-of-abstraction fit

This belongs in the unit test fixture. The change repairs test-local setup and does not add a production check or duplicate an existing authority.

## 4. Signal vs authority compliance

No block/allow surface is changed. This is a test correction and does not hold authority.

## 4b. Judgment-point check

No new static heuristic or competing-signals decision point is introduced.

## 5. Interactions

The test uses the state directory returned by its own setup helper and retains the persisted-state assertions before reboot. It does not alter shared fixtures or service wiring. The Mini screen must verify the edited test at the exact staged tree before the commit proceeds.

## 6. External surfaces

No API, CLI, configuration, user-facing wording, or external service behavior changes.

## 6b. Operator-surface quality

No operator surface changes.

## 6c. Delight the user

No user-facing screen changes; screenshots are not applicable.

## 7. Multi-machine posture

Machine-neutral test-only change. It adds no machine-local state or behavior.

## 8. Rollback cost

Low. Reverting the test and its two review artifacts restores the prior fixture. There is no persisted-state migration or runtime behavior to undo.

## Conclusion

No runtime side effects identified. The material test risk is reduced specificity of the post-restart job assertion; the surrounding assertions still establish that the flaky receipt was not reused, and the Mini screen remains the required validation for this exact tree.

## Second-pass review (if required)

Not required for this Tier 1 test-only fixture correction. The independent Mini screen is pending from Turns.

## Evidence pointers

- `tests/unit/localVerify/LocalVerifyService.test.ts`: setup now supplies `s.stateDir`; reboot assertion checks that one job is spawned without calling the out-of-scope `inputOf` helper.
- No tests were run by the author in the Studio. Turns owns the Mini screen and exact-tree precheck.

## Class-Closure Declaration (display-only mirror)

Change class: correction — corrects: a regression test calling helpers outside its describe/setup scope — surface: no user-visible product behavior; the test can now reach its intended assertions

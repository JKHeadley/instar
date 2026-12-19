# Side-Effects Review — Smaller Recovery Installation Fixtures

**Version / slug:** recovery-fixture-core

**Date:** 2026-12-19

**Author:** Echo, Scaling the Test Line

**Reviewer:** Ladder Operations (non-author), 2026-12-19. Verified all 38 runtime files by content and checked that the four suites keep their slot and assertion paths. Source review only.

**Change class:** capability — ladder: not applicable: no config flag, only recovery installation test fixtures and their checks change

## Summary of the change

Four recovery installation suites still copy both entry scripts and the complete recovery directory. A shared test helper follows literal relative JavaScript references from those scripts and the top-level recovery modules. It copies each referenced core module once into the fresh test folder, including transitive references.

- tests/helpers/stageRecoveryDist.ts
- tests/integration/recovery-installation-control-lifecycle.test.ts
- tests/integration/recovery-installation-lifecycle.test.ts
- tests/integration/recovery-installation-refusal-lifecycle.test.ts
- tests/integration/recovery-installation-update-lifecycle.test.ts
- tests/unit/stage-recovery-dist.test.ts

## Decision-point inventory

A set of module paths prevents repeated copies and cycles. All existing assertions remain in the control, refusal, update and general installation suites. The new unit suite checks both script roots, the complete recovery directory, re-exports, nested dependencies, cycles, exclusion of unrelated core files, isolation between copies, changed inputs and failure on a missing dependency.

## 1. Over-block

A quoted relative JavaScript path in a comment or example could trigger an extra copy or a missing-file error.

## 2. Under-block

A computed path or a new import spelling may escape the selection. The real builder and smoke start still check the staged runtime. An unexercised computed dependency could remain undetected.

## 3. Level-of-abstraction fit

Only the test installation fixture chooses the smaller input. The shipping recovery code is untouched.

## 4. Signal vs authority compliance

A staging error fails the test. Production slot checks still determine whether the runtime is valid.

## 4b. Judgment-point check (Judgment Within Floors standard)

The same path rules apply to every case. No failure is reclassified or retried.

## 5. Interactions

The existing slot helper still digests staged inputs and verifies each copy. Each suite retains its mocks, setup and teardown.

## 6. External surfaces

No public command, route or configuration changes.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

File errors identify the path that could not be copied. No operator action changes.

## 7. Multi-machine posture (Cross-Machine Coherence)

Each worker uses its own built files. The copy operation can fall back to a regular copy where cloning is unavailable.

## 8. Rollback cost

Revert this test-only change to copy the entire core directory again. No setting or migration is involved.

## Migration parity

No installed file changes.

## Unverified, stated plainly

The time saved on a whole verification run depends on the other tests running alongside these suites.

## Seen before

- **Searched:** Recovery installation fixture changes in the side-effects records.
- **Found:** 2026-12-12 (recovery-fixture-setup, #4663).
- **Differs:** The earlier change reuses a verified runtime slot for identical inputs within a file. This change reduces the input files copied before the slot is built or reused.

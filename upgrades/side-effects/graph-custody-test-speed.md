# Side-Effects Review — Graph custody paged-core test stops waiting on real drive flushes

**Version / slug:** `graph-custody-test-speed`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: a unit test file spends about 212 s waiting on real macOS full drive flushes — surface: tests/unit/graph-custody-paged-core.test.ts only`

This is a Tier 1 test-only change and is reversible. The author has not run it, because the coordinator owns the test slots.

## Summary of the change

A `beforeEach` in the test file replaces `fs.fsyncSync` with a stub that calls `fs.fstatSync(fd)`. The existing `afterEach` already calls `vi.restoreAllMocks()`, so the stub never outlives a case. The src stores import the default `node:fs` object and call `fs.fsyncSync` at call time, so the spy reaches them. Other graph tests already spy on `fsyncSync` the same way to inject faults.

## Decision-point inventory

- No production decision point changes. The test file is the only file touched.

## 1. Over-block

None. Nothing new is refused. A closed or invalid descriptor still throws, because `fstatSync` throws EBADF just as the real flush would.

## 2. Under-block

This file no longer exercises a real flush to physical storage. No case in it asserts on flush behaviour, and an in-process unit test cannot observe crash durability. Fault injection on fsync stays covered by the integration tests that spy on it, such as graph-custody-activation-pins and graph-default-boot.

## 3. Level-of-abstraction fit

The stub lives in the test only. Production durability code is untouched.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: this change adds no signal and no authority.

## 4b. Judgment-point check

None added.

## 5. Interactions

Case 3 spies on `GraphPagedCustodyStageStore.prototype.open`. That spy is independent of this one, and both are restored after each case. Every case still gets a fresh temporary root and a fresh live instance.

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable; this changes a test only.

## 8. Rollback cost

Remove the three added lines and the `beforeEach` import. Nothing else needs repair.

## Conclusion

This removes the measured dominant wait from the slowest unit file without changing any assertion or fixture. The saving is an estimate until a timed run confirms it.

## Screen

Screen by Turns on this exact code tree: tests/unit/graph-custody-paged-core.test.ts, lint and tsc.

## Second-pass review

**Reviewer:** stewardship (stewardship, a peer session, not the author's subagent). CONCUR, message 81cdabcf-7d33-4d42-b9f4-68cb92c5f739, harm-only, one round: "The beforeEach stub is scoped to this test file and the existing afterEach restores mocks after each case, including the explicit fsync calls in test setup. fstat preserves descriptor validity checking (including EBADF); the tests read back same-process filesystem state and do not assert physical crash durability or fsync error handling. I found no material harm in removing real flush latency here."

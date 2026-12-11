# Side-Effects Review — Running the two lease-window waits side by side

**Version / slug:** `slow-files-setup-once-2`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: the app-conversations lease-renewal e2e file waits out the same real 65-second window twice in series — surface: tests/e2e/app-conversations-lease-renewal.test.ts only`

Tier 1, test-only change, reversible. Not run by the author; the coordinator owns the test slots.

## Summary of the change

The two cases in the file now use it.concurrent and the test-context expect and onTestFinished. The shared afterEach cleanup list is replaced by a per-case onTestFinished close, so one case finishing cannot close the other case's lease while it is still waiting.

## Decision-point inventory

- tests/e2e/app-conversations-lease-renewal.test.ts — modify — run two independent real-time cases concurrently; per-case cleanup.

## 1. Over-block

None. No product decision changes.

## 2. Under-block

The proof is unchanged: each case still waits the full real 65 seconds and asserts the lease is held at epoch 1. A regression that drops renewal still fails both cases.

## 3. Level-of-abstraction fit

The change sits in the one test file whose cost is the serial wait; the shared fixture helper is untouched.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — test-only change; no signal or authority is added.

## 4b. Judgment-point check

None added.

## 5. Interactions

- Each fixture has its own mkdtemp root, machine identity, LocalLeaseStore and MultiMachineCoordinator; no fake timers, module spies or environment changes. The only shared object is the DegradationReporter singleton, which the cases never assert on.
- The global afterEach in tests/vitest-setup.ts still runs for each case.
- The e2e lane keeps fileParallelism off, so no other file overlaps these two cases.

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable; test-only.

## 8. Rollback cost

Revert the one file.

## Conclusion

Saves an estimated 65 seconds per full verification run without weakening what either case proves.

## Screen

Screen by Turns on this exact code tree: tests/e2e/app-conversations-lease-renewal.test.ts, lint and tsc.

## Second-pass review

**Reviewer:** echo-scaling-the-test-line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message b7618baf-d766-490f-b021-a439775cabac, harm-only, one round: "I checked originLeaseDependencyFixture: each call creates a unique mkdtemp root, machine identity/keypair, store, coordinator, lease and transport; no shared listener or mutable module state appears in this test path. Test-context cleanup closes only that fixture, and both cases retain their full 65-second waits and assertions. No concrete isolation or correctness harm found."

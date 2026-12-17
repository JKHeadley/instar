<!-- bump: patch -->
## What Changed

The host test-runner semaphore tests no longer use fixed process ids that can equal the test's own process. The semaphore treats its own process id specially: its signal path refuses to signal itself and frees the slot. A fixture id such as 40705 can be the test worker's real id on a busy machine, and then a test expecting a signal finds no row. Every fixed holder id in that file now goes through a helper that returns a different number when the id would be the test's own process or its parent. A new control case shows that the same expired holder carrying the test's own id gives exactly that empty result. The gate-4 check now prints a short failure-only summary: whether the id was the test's own, the fake signal count, the reclaim reasons, and the refusal, mismatch and capacity-only counts. Test file only.

## What to Tell Your User

Nothing. This is internal test reliability.

## Summary of New Capabilities

None.

## Evidence

Not reproducible on demand: the failing screen did not record the test worker's process id, so the original cause cannot be proven. The new control case reproduces the exact symptom deterministically with the test's own id (no row, no signal, one self-refusal, reclaim reason ttl-mismatch). The distinct-id case keeps its tombstone and its fake group signal.

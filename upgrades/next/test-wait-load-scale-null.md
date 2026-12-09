<!-- internal-only -->
# A test wait with no test timeout says null

## What Changed

`waitDeadlineMs()` in `tests/helpers/loadScale.ts` accepts `null` for "no test timeout". An omitted argument still reads the running worker's timeout. `tests/unit/test-load-scale.test.ts` passes `null` where it meant "no cap", so the pre-push smoke runner's 10 s timeout no longer shortens the expected wait. Test-only.

## Evidence

The assertion expected 15 000 ms but got the smoke runner's capped 8 000 ms and failed the Laptop smoke tier (ODC f4f6ef85). Screen mwait2 GREEN, 645/645.

## What to Tell Your User

None — internal change (no user-facing surface).

## Summary of New Capabilities

None — internal change (no user-facing surface).

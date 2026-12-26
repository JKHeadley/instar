# The joined supervision test no longer waits for real provider clocks

## What Changed

The test now aborts its timeout signal with a real TimeoutError, waits for the late fetch to start on the real clock, then advances Date.now by 16,500 milliseconds and keeps that clock while the late row is observed.

## What to Tell Your User

The supervision test finishes without waiting for real provider timeouts, while still checking the same production behavior.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Before: 50.3 seconds in each of eleven runs on the Mac mini on 25 December 2026, and 50.276 in one full run on the M5. After: 20.2 seconds on the Mac mini. The timeout is still checked at exactly 15,000 milliseconds and the lease remains 16 seconds. The test keeps every existing expectation and adds one expectation that the shipped timeout is requested for exactly 15,000 milliseconds. The old-code red version removes the lease comparison from JobSupervisionStore.settleCall, and its late-row assertion fails because the late answer is incorrectly allowed to settle the row. No program file changed.

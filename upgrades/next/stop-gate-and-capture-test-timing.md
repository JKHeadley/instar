<!-- bump: patch -->
## What Changed
Two unit test files that each failed a full run under load and passed alone are made load-proof. `tests/unit/UnjustifiedStopGate-call-budget.test.ts`: the case "onProviderSettled fires when the provider call really ends" measured wall-clock time (at least 140 ms) and failed with 98 ms on a loaded machine, where a timer can fire early against the wall clock. It now checks the order directly: the callback has not fired when the timed-out evaluate returns, and when it fires the provider call has already ended. Its fixed 200 ms sleep becomes a wait for the callback. `tests/unit/serendipity-capture.test.ts`: the capture script ran under a fixed 10-second limit; under load the script (which spawns several tools) can run longer, the limit killed it, and the test saw exit status 1. The limit now uses the shared load-scaled deadline (waitDeadlineMs), and the patch-file case prints the script's stderr if it ever fails again.

## Why
A failed file in a main run costs a retry, and a retried run cannot set the no-retry baseline merges are measured against. Both files are on the retried list since 9 December.

## What Stays the Same
Production code is unchanged. Every other case and assertion in both files is unchanged; the stop-gate case still proves the callback waits for the real end of the provider call rather than firing at the timeout.

## What to Tell Your User
Nothing needs telling. This is an internal test reliability change.

## Summary of New Capabilities
No new capability.

## Evidence
Local Verify failure records: UnjustifiedStopGate-call-budget "expected 98 to be greater than or equal to 140" (10 Dec 10:35Z); serendipity-capture "accepts a valid patch file: expected 1 to be +0" (10 Dec 17:17Z), where the runner maps a killed child (status null) to 1. The serendipity cause (the 10-second kill) is inferred from that mapping; the added stderr message will name it if it recurs.

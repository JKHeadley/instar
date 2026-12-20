# A Test No Longer Waits While a Program Retries

**Change class:** correction — corrects: observed: the isolation test of the fold calls waits for the Claude program's time limit, because the test's own server refuses each call in a way the program keeps retrying — surface: the test server's refusal says not to retry, so each launch ends by itself

## What this is

A test checks that some of the agent's own Claude calls ignore personal settings. It starts the real Claude program and lets it talk to a small server on the same machine, which refuses every call and writes down what it received.

## What went wrong

The Claude program kept retrying the refused call until a limit of 30 seconds stopped it. The test had its answer after about one second and waited for the rest.

## What changes

The small server now says that retrying is pointless, and the program stops by itself. By hand the five cases took 129 seconds before and 6 to 9 seconds after. Every check in the test stays.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the history of foldCallIsolationGateHarness.ts and of the three test files that use it
- **Found:** 2026-12-03 (the test was added), 2026-12-11 #4606 (split over three files), 2026-12-13 #4673 and #4682 (launches judged only by a marker file stop once the marker exists)
- **Differs:** those changes split the waiting or stopped some launches early; this one removes the reason the other launches wait

## What to decide

No action is needed from the owner.

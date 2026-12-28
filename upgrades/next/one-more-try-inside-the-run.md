<!-- bump: patch -->
## What Changed

`monitoring.localVerify.laneShards.oneRetryUntil` names an end time at most 48 hours ahead. Until then a failed test file whose imports reach the change is run once more alone, if at most two cases failed in the whole run and the change does not edit that file. Every try, and every red file without one, is a line in `one-retry.jsonl` beside the recorded test times. Off by default.

## What to Tell Your User

Nothing. This concerns only machines that test changes to Instar.

## Summary of New Capabilities

With `monitoring.localVerify.laneShards.oneRetryUntil` set to a time at most 48 hours ahead, a failed test file that uses the change gets one more try alone inside the run. Off by default; it ends by itself.

## Evidence

- The change: 6,034 of 6,035 cases pass in 241 files, 1 skipped.
- The change: 937 of 937 cases pass in 29 files, 0 skipped.
- Damaged on purpose (any number of failed cases gets a try, and a try may take nine minutes): 279 of 282 cases pass, exactly 3 fail (our Linux machine, result onerepeatR4).

# The standby message test waits for its cases side by side

## What Changed

The end-to-end test for the standby messages lets its cases wait side by side instead of one after another. Each case has its own folder, stand-ins and proxy. The waits and the checks are the same.

## What to Tell Your User

Nothing to do. Only a test changes.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Before: 92.1 seconds for 44 cases on the Mac mini on 25 December 2026. After: 22.9 seconds for the same 44 cases on the same machine. Compared case by case, none of the 44 took more than 23 milliseconds less or 32 milliseconds more than before, so no wait became shorter; they only overlap. Twenty repeats of the changed file, 880 cases, all passed, each repeat between 22.90 and 23.03 seconds (receipt scr-jstandbytrial-66a90b58). The verdict line of that receipt says RED, and only because three listed unit files gave no result: tests/unit/NovelFailureReviewer.test.ts, tests/unit/PrimaryAggregatorLease.test.ts and tests/unit/monitoring/FrameworkParitySentinel.test.ts. They were taken from an older list and had been removed from the main version the same evening; no case failed. With a busy processor, four copies of the file ran, each beside 12 busy threads on 10 cores: 45 of 45 cases passed in every copy (the 44 cases and one that checks the load), in 22.9 to 23.0 seconds (receipt scr-jstandbyload-49f370af, all green). The lines with a case name, a wait, a limit or a check were compared by a script before and after: 168 lines, all the same. 44 cases before, 44 after.

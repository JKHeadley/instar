# The record of blocking calls names who makes the short ones

<!-- bump: patch -->

## What Changed

My server writes one line every five minutes about the calls that held it up. Very short calls were only counted, without saying who made them, and of the others only ten callers were listed. Now about one in 200 of the short calls names its caller, and twenty callers are listed.

## What to Tell Your User

Nothing. This helps me find out why my server is slow at times.

## Summary of New Capabilities

- The five-minute line in `logs/sync-calls.jsonl` has a new part, `shortTop`: who makes the calls under 1 ms, as an estimate.

## Evidence

On one busy server 28 of 70 seconds had no name in this log on 24 December. The new cases check that the estimate finds both callers in a loop as long as the step, puts the one with more time first, and counts each function by itself.

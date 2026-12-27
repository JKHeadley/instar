<!-- bump: patch -->
## What Changed

When GitHub reports a red run of main, the coordinating machine now runs only the test files that run names, also while its own daily full check of main is due. Before, each such report could start a full check by day.

## What to Tell Your User

Nothing. This is about our own test runs.

## Summary of New Capabilities

None.

## Evidence

Seen in the log of 27 December 2026: host-main-red with one file at 05:04:41.133, and 0.6 seconds later the start of main without a file list. Two such reds came within one hour. Without the repair both new cases turn red: with the credit used up, and right after a server start.

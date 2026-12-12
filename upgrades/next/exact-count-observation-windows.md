<!-- bump: patch -->
## What Changed
Tests only. Two tests whose point is that exactly one update apply, or exactly two session refreshes, happens had been changed to stop watching the moment that count arrived, so a late extra one could slip past. They now wait for the count and then keep watching for one more interval (one 1.2 s coalescing window; one 750 ms refresh step) before checking the exact count.

## What to Tell Your User
Nothing changes for you.

## Summary of New Capabilities
None.

## Evidence
Scaling's review on 11 Dec 2026 (message d0945c0e) of the fixed-wait car merged in #4585.

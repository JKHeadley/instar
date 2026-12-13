<!-- bump: patch -->
## What Changed
One internal end-to-end test sometimes failed while cleaning up after itself, although all of its checks had passed. It now waits for the test server to stop and gives the cleanup a little longer, so a slow machine no longer throws away a whole test run.

## What to Tell Your User
Nothing changes for you.

## Summary of New Capabilities
No new capability.

## Evidence
The failure was seen twice on one test machine (6 and 13 December 2026), each time after all seven checks passed.

<!-- bump: patch -->
## What Changed
The slow-call recorder's counts now include how many log lines are still being written, and the timed-sync-log test waits for that number to reach zero before it records its next line. Before, a busy machine could let the test see the line in the file while its write had not finished, so the next line was dropped and the test waited 15 seconds for a row that never came.

## What to Tell Your User
Nothing changes for you. One test that sometimes failed on a busy machine no longer holds up an update.

## Summary of New Capabilities
No new capability.

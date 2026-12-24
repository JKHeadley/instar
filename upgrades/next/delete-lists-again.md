<!-- bump: patch -->
## What Changed

Deleting a folder now lists its contents again at each repeat. Until now, on Node 22, a file that another process added during the delete made all repeats fail with "directory not empty".

## What to Tell Your User

Clean-up of folders no longer fails when another program is still finishing its last write into them. You do not need to change any settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On Node 22 a process went on writing into a folder while it was deleted. The old delete failed in 5 of 5 attempts, after about 5.6 seconds each. The new one succeeded in 3 of 3, after at most 1.1 seconds. Node 24 does not have the fault: there both ways succeed, so the short test run on Node 24 shows only that the delete gives up after the right number of tries; the fault itself was measured on Node 22. The line's log holds 13 failed test runs with this error between 6 and 24 December 2026, in the wording of Node 22.

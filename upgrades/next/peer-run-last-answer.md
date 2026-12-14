<!-- bump: patch -->
## What Changed
The test line's status now shows, for each run handed to another machine, when that machine last answered, whether it says the run is still going, how many test files have finished and which kinds of tests are running.

## What to Tell Your User
Nothing changes for you. Your agent can now tell a slow test run on another machine from a stuck one without waiting for a time limit.

## Summary of New Capabilities
Five read-only fields on each handed-out run in the test line's status.

## Evidence
On 14 December 2026 a group of changes waited 23 minutes because the status showed only that another machine had accepted the run.

# The nightly check of my reply scripts really checks

<!-- bump: patch -->

## What Changed

Every night I am supposed to compare the scripts that send my replies with the ones I was delivered with. That job could never start on an installed agent, but it reported success. It now runs, looks at my own scripts only, and counts as failed when it cannot check.

## What to Tell Your User

Nothing. If one of my reply scripts was changed or damaged, I now notice it myself.

## Summary of New Capabilities

- None.

## Evidence

On 24 and 25 December the job printed that its tool was not found and that it skipped the check, and both runs were recorded as a success. The built check, started by hand from an installed 1.3.2514, looked at ten scripts in under a second. New cases run the job's command the way the scheduler does and check that a failure is a failed run.

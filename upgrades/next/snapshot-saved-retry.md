<!-- bump: patch -->
## What Changed
When the unit test stage finishes with every test passing but exits only because the test runner's worker timed out saving its snapshot record under load ("Timeout calling snapshotSaved"), the check now reruns that stage once, as it already did for the worker's progress-report timeout. Before, that one message turned the whole check red with no test failed.

## What to Tell Your User
Nothing changes for you. Fewer updates should be held up by a test check that failed only because a machine was busy.

## Summary of New Capabilities
No new capability. The existing one-time unit retry now also covers the snapshot-saved worker timeout.

## Evidence
Studio main check on 6c03b98f, 12 Dec 2026 13:14 UTC: the unit lane exited 1 with zero failed tests and the only error was the snapshot-saved worker timeout, under heavy load. Unit tests cover the new message alone and mixed with the task-update timeout, and mixed with any other error or a different worker timeout, which still gets no retry.

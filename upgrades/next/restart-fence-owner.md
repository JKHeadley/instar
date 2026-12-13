<!-- bump: patch -->
## What Changed
When two update restarts overlap, the one that loses no longer lifts the pause that keeps new test runs from starting while the restart is pending. Before, a second test run could start just before the restart and be lost.

## What to Tell Your User
Nothing to do. Updates restart a little more cleanly: a test run can no longer start in the moment before an update restart.

## Summary of New Capabilities
No new capability. A fix to an update race.

## Evidence
Studio main check, 12 Dec 2026: the LocalVerifyService deferred-restart test spawned two runs where it expected one. The 1 s 'restart hold ended' retry requested the restart first; the explicit call then hit the same-version cooldown and cleared the shared pause, so the next tick started a second run. The same failure was seen on 13 Nov 2026.

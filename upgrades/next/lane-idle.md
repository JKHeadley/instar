<!-- bump: patch -->
## What Changed

While `monitoring.localVerify.routineMainDispatch.secondLaneMachineId` is set and that machine runs no change, the log of the test queue holds a `second-lane-idle` line each time the reason changes.

## What to Tell Your User

Nothing changes for you. If you use a second computer for testing and it does not help, your agent can now see the reason at once.

## Summary of New Capabilities

The log of the test queue says why a second test machine that is switched on starts nothing.

## Evidence

Seen on 25 December 2026, 21:17 to 21:18 Pacific time: the setting was on, one change ran on the first machine, three changes that share no file waited, and the log held neither a start nor a refusal. With the installed program and a copy of the state the cause was confirmed: with the old pair state the second lane is off, without it it is on.

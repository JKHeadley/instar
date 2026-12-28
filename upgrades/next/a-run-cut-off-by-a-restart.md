# A job run that a restart cut off is closed

## What Changed

A job run whose session was ended by a server restart is closed as failed with the reason that a restart cut it off. A job session that outlives a restart closes its run with its own result. Neither raises an alarm or the job's failure streak on account of the restart.

## What to Tell Your User

If a restart interrupts a scheduled job, its record now says so instead of staying open.

## Summary of New Capabilities

No new route or setting. The history of a job shows runs that a restart cut off.

## Evidence

Two new cases in the existing test file of the scheduler. The first starts the scheduler over a run history with seven runs: two whose sessions are gone, one alive, one still starting, one of another machine, one of a script and one finished. Only the first two are closed, the job's own state is unchanged, and the hourly email sweep reports the finished run alone. The second ends a session that outlived the restart and reads its real result in the record.

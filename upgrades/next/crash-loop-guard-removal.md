<!-- bump: patch -->
## What Changed

The crash-loop guard for scheduled jobs (`CrashLoopPauser`) is removed. It could not switch off a job when the jobs file is a plain list, and its rule of three failures in a day would have switched off jobs that recover by themselves. The scheduler's alert after repeated failures in a row stays as it is. A leftover `monitoring.crashLoopPauser` setting has no effect and can stay.

## What to Tell Your User

I no longer show a safety check that did nothing. If a scheduled job keeps failing, I still raise an alert, but I do not switch the job off by myself.

## Summary of New Capabilities

None. This removes a guard.

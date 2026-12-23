<!-- bump: patch -->
## What Changed

After a server start, a scheduled job runs as "missed" only if one of its scheduled times passed since its last run. Jobs with uneven gaps between their times, such as 09:30 and 17:30, no longer run early after a restart.

## What to Tell Your User

Restarting me no longer makes some scheduled jobs run a second time. Jobs that missed their time while I was off are caught up under the same time limit as before.

## Summary of New Capabilities

None. This corrects when the scheduler treats a job as missed.

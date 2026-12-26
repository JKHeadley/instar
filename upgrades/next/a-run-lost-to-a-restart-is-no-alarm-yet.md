# A job that misses one run through a restart is no longer called stopped at once

## What Changed

After a restart, a scheduled job that lost one run is given until its next own time before it is reported as not running.

## What to Tell Your User

Nothing to do. A job that has really stopped is still reported. If it stops together with a restart, the notice can come later, by at most one interval of the job and never more than an hour.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The real check with a made-up job and a simulated clock. For stops of two minutes, begun at each minute of an hour, notices before the job's next own time went from 12, 18, 12, 9, 6 and 3 of 60 to none, for jobs every 5, 10, 15, 20, 30 and 60 minutes. Nine new cases, four of which fail without the change: one time lost to the restart, a start within the grace period, an hourly job, and a job that runs at its next own time and is not reported. Five hold before and after: a deadline that had run out before the start, two lost times, a daily job, no restart near the time, and a job tied to another machine.

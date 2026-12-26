# A future first run is no longer caught up early after restart

## What Changed

checkMissedJobs keeps its age test, then calls task.nextRun(new Date(firstSeen)). It skips when that result is absent or later than now.

## What to Tell Your User

A job whose first date has not come yet waits for it, also after a restart. A job that really missed its first date is still caught up.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The report of 25 December 2026 names a job with the timetable 0 10 2-8 1 *, created on 24 December and never run, which was started on 25 December with the reason "missed". Three cases use a local fake Date and no started jobs: the future January window fails on the old code, while an overdue daily job and an overdue January window pass before and after. The planned red is exactly one case.

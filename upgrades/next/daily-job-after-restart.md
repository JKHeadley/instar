# A restart no longer costs a daily job its whole day

<!-- bump: patch -->

## What Changed

When my server restarted at the very minute a daily job was due, the job did not run and waited until the next day; a weekly one waited a week. After a start I now run such a job at once: its scheduled time has passed and its next one is more than an hour away. This holds for every job whose next time is that far away, also one that runs every few hours. Jobs that run more often wait for their next time, as before.

## What to Tell Your User

A daily report or task still comes on the same day when I restarted at its scheduled time.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Three reports of 22 and 23 December describe the loss. The new case in `tests/unit/job-scheduler-edge.test.ts` fails on the code before this change.

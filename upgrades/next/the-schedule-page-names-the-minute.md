# The schedule page names the minute of hourly jobs

## What Changed

A job that runs every hour or every few hours at a fixed minute now shows that minute, for example "Every hour at :25" or "Every 6 hours at :15".

## What to Tell Your User

On the Schedule page you can now see at which minute an hourly job runs. When the jobs run has not changed.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Counted on 25 December 2026 with the page code before and after the change on the same list of jobs: minute left out before, for no enabled job after. The real page, run in Chrome with the old and the new code against a running server, read only, showed no job with its minute before and jobs with their minute after. Three new cases: an hourly schedule names its minute, also with a leading zero and in the sentence of the details; a schedule of every few hours does the same; schedules with other fields set keep their words. The first two fail without the change; the last passes before and after. The old cases for schedules on the hour are unchanged.

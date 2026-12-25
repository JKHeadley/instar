# No silence alarm while a job is still at work

## What Changed

You could be told that a scheduled job had gone silent although it was at work and in order. This warning now waits until the job has used up the time it says it needs.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

39 warnings on 21 December 2026, 37 of them while the job was running. A test lets a job of six minutes start every ten minutes for two hours: no warning. Then one run takes longer than the eight minutes it is allowed: exactly one warning. A job without a stated time, with an unreadable start or a start in the future is reported as before.

# A job bound to one machine runs its missed time once

## What Changed

After a takeover, a job whose setting is `run-once` and that is bound to exactly this machine runs its missed time once. Several missed times of one job become one run. Several jobs start one after another, the first after five minutes. All other jobs keep the present rule.

## What to Tell Your User

A daily job that belongs to one computer no longer loses its day when another computer led for a while. It runs once, a little later.

## Summary of New Capabilities

No new route or setting. The setting `run-once` now works for a job bound to one machine.

## Evidence

Two new cases in the existing test file for missed times. The first lets a machine take the lead again, with one bound job, one bound to two machines and one bound elsewhere: the bound one is started once, after five minutes, and the note was written before the start. The second repeats the takeover after a start that may have been cut off: the job is not started again and a question is recorded.

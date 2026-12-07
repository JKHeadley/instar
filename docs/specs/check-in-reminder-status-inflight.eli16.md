# The check-in reminder's status says when a pass is still running (plain-English overview)

## What this is

The check-in reminder is the part of Instar that posts one reminder when a promised check-in time passes. Every few minutes it runs a "pass" over open promises, and its status page (`GET /commitments/check-in-reminder`) shows when the last tick started and the result of the last pass.

## What went wrong

On 5 December the Gap Fixes Go Live session switched the reminder from practice to live at 15:09. A status read at 15:12 seemed to show it still in practice. It was not: the 15:12 pass ran live and sent five reminders. The status page stamps the tick time when a pass starts, but only replaces the result when the pass finishes. Reading it while the 15:12 pass was running showed the new 15:12 time beside the old 15:07 practice result, with nothing saying they belonged to different passes.

## What changes

The last result now carries its own start and finish times, and the status says whether a pass is running right now and since when. A read during a pass therefore says "running since 15:12" and shows the previous result with its own 15:07 times, so nobody mistakes it for the new pass.

## Safeguards and what to decide

Nothing about how reminders are sent changes; only what the status page reports. The new fields are added beside the existing ones, so anything reading the old fields keeps working. Nothing needs deciding: this is a small correction owned by Gap Fixes Go Live (its defect 11).

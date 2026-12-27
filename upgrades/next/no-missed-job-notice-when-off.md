# No missed-job notice for a switched-off job

## What Changed

When the lead moves to another computer, a planned job may miss its moment, and the agent puts up the notice "Review missed job". It did so for switched-off jobs too, where there is nothing to review. The pass that repeats the notice now closes it for a switched-off job, with the reason "Job is switched off", and raises it again only when the job is on.

## What to Tell Your User

I no longer ask you to review a missed run of a job that is switched off.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One test holds both sides: for a switched-off job nothing is sent, both notice keys are closed with the reason and the sent mark is gone; the same job switched on is asked about once.

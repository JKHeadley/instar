# A failing job is shown even when the agent has no messaging service

## What Changed

On agents without a messaging service, nobody learned that a scheduled job kept failing. It is now on the attention list.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Eight reports from 22 to 25 December, from agents without such a service. In one a job had failed 236 times in a row and nobody had been told; in all of them the notice was tried again every hour with the reason "No scheduler delivery sink is configured". New tests: one entry for the job, refreshed by a reminder instead of doubled; nothing is written when Telegram is there; nothing is written before the start has settled which services exist; the entry is closed when the job works again, also after the owner has marked it as seen. The first and the last fail on the code of today. The case that the list cannot be written keeps the retry of today.

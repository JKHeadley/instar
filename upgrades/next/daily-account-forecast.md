# A daily review of account allowances

## What Changed

The morning job records weekly projections for agents with multiple accounts and creates a planning entry if one is missing.

## What to Tell Your User

If you use several accounts, your agent now records a daily forecast of how much of each allowance you are likely to use. You can turn off the daily review.

## Summary of New Capabilities

A daily script records weekly projections and notices in the local token pacing history for the next initiative review.

## Evidence

The script reads the forecast at 8:15 each morning by default. It skips unavailable forecasts and installations with fewer than two accounts. An installation keeps a custom schedule or an explicit choice to disable the job. The upgrade test covers an existing custom schedule and a disabled job. The server tests cover missing forecasts, stale readings and an existing initiative.

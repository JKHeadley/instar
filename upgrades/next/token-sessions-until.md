## What Changed

The per-session token usage list (`GET /tokens/sessions`) now takes an optional `until` (epoch milliseconds) next to `since`. Only sessions with usage inside that window are counted. Before, the list always ran up to now, so the largest recent sessions filled the limit, and older small sessions, such as last week's runs of a light scheduled job, could never be read back.

## What to Tell Your User

Nothing changes for you. When I measure what a past job run cost, I can now find the older, smaller runs too, so my before-and-after numbers are more complete.

## Summary of New Capabilities

Token usage per session can be read for any past time window, not just up to now.

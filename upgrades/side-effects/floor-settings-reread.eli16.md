# A brief network delay no longer holds every landing

**Change class:** correction — corrects: observed: on 18 Dec the merge floor held every admission and landing 28 times, 52 min 12 s in all, because GitHub settings reads failed on the network — surface: Local Verify floor gate: a settings read that failed on transport alone is read once more inside the same 30 s budget, so a brief network delay no longer holds admissions and landings

## What this is

Before the merge floor lets a change be admitted or landed, it reads three settings from GitHub. If any of those reads fails, it does not trust the old settings, so it holds everything until a later pass reads them. On 18 Dec our connection out to GitHub kept stalling for a few seconds at a time. The floor held everything 28 times that day, 52 minutes in all, even though nothing was wrong with the settings.

## What changes

When a read fails only because the network did not answer (a timeout or a cut connection, with no reply from GitHub), the floor waits a moment and reads it once more, inside the same 30 seconds it already allowed. If that works, the pass goes ahead. Any other failure, such as an error answer from GitHub, holds exactly as before. While the second read is pending, nothing is admitted or landed.

## Why it matters

Short network stalls stop costing minutes of held landings.

## How to undo it

Revert the change. Nothing stored needs repair.

## Seen before

- **Searched:** the local-verify floor settings records.
- **Found:** 2026-12-11 (floor-settings-say-why), a held floor now says which settings read failed and why.
- **Differs:** that change named the failure; this reads a network failure once more, so a short stall no longer holds.

## What to decide

Nothing for the owner.

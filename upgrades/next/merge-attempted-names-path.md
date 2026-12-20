## What Changed

The green-PR merger's merge-attempted line in its journal now records which route the attempt came from (its regular check, or a Local Verify hand-off), the merge floor, the change's overall check result, and the hand-off's base proof when there is one. Merging behaviour is unchanged.

## What to Tell Your User

Nothing changes in how changes merge; when we look back at a merge, the log now says how it happened.

## Summary of New Capabilities

No new setting. More fields on the existing merge-attempted journal line.

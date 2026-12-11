# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

When a full local check of main finishes green, Local Verify now rechecks a newer squash merge that was waiting on that parent result. If the existing signed test proof still matches the landed tree and all current safeguards pass, it records the child as covered and removes only that child's queued full check. A stale queued main check continues to retarget the current protected head before it starts.

## What to Tell Your User

After a change lands while its parent check is still running, Local Verify can use the already completed parent check to validate the next step when the signed test result proves the exact landed tree. This avoids repeating a full check for work that is already covered. Missing or changed proof still gets a full check.

## Evidence

The service test covers a squash that queues before its parent turns green, then is credited after the parent check and no longer starts a duplicate full run. Existing dispatch tests cover replacement of stale queued heads and the pinned second-strike exception.

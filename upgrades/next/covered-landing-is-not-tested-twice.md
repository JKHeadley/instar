<!-- bump: patch -->
## What Changed

After a landing beside another one, the coordinator tests `main` once more only when no complete run has covered both. If a complete green run has ended since that landing, it now waits for the answer whether that run held the landing, at most until twenty minutes after the landing. Without such a run, or when the answer is no or cannot be read, the check of `main` starts as before.

## What to Tell Your User

Nothing. This concerns only machines that test and land changes to Instar.

## Summary of New Capabilities

A landing that a finished green run already covers no longer starts a second complete check of main.

## Evidence

- The change: 6,481 of 6,484 cases pass in 298 files, 3 skipped.
- Damaged on purpose (the new cases on the old program): 509 of 513 cases pass, exactly 4 fail.

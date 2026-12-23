<!-- bump: patch -->

## What Changed

When a full check of main finishes after main has moved, the next check waits until the program has decided whether the finished one can serve as a baseline. That wait was missed when the landing's release commit had already joined the queued check. It is now kept.

## What to Tell Your User

Nothing to do. The computer that checks main repeats fewer full checks.

## Summary of New Capabilities

None. An existing wait covers one more case.

<!-- bump: patch -->

## What Changed

When a portable job installation fails, the receiving machine now checks the shared ten-second deadline before starting each restore, including retries. An attempt already in progress can finish.

## What to Tell Your User

If the machine runs out of time while undoing a failed transfer, it keeps the job from running and shows which files still need attention.

## Summary of New Capabilities

This corrects the existing time limit for recovery.

## Evidence

The portable restore test simulates five successful restores consuming the ten seconds. It checks that two files remain listed and that the job stays blocked.

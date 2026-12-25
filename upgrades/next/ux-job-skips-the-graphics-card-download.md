# The UX job on GitHub skips graphics-card files too

## What Changed

The check on GitHub that looks at messages between agents no longer downloads files for graphics cards. Your agent works as before.

## What to Tell Your User

Nothing to do. This concerns only how changes are checked before you get them.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The log of the failed job of 24 December 2026 ends with ETIMEDOUT in this download. All 199 runs of the workflow since 10 December were counted; this was the only one that failed. The new test case is red on the old workflow.

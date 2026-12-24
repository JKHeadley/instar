# Problem reports work again after their file was damaged

<!-- bump: patch -->

## What Changed

The local list of problem reports lives in one file. If that file held valid JSON that is not a list, every new report failed. If it held no valid JSON at all, the next report replaced it. Now the damaged file is moved aside under a new name and a new list starts.

## What to Tell Your User

If my list of problem reports is ever damaged, I can still report a problem, and the damaged file is kept.

## Summary of New Capabilities

A damaged report list no longer stops new reports and is not overwritten.

## Evidence

Reported in #93 and #124. The new cases in `tests/unit/feedback-manager-edge.test.ts` fail on the code before this change.

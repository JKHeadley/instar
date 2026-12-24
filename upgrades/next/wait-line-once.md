# The watchdog names a waiting command once in the log

<!-- bump: patch -->

## What Changed

The session watchdog leaves commands alone that wait on purpose. It wrote a line about each of them at every look, about every half minute. The line is now written once for each command and reason. Which commands are left alone is the same as before.

## What to Tell Your User

Nothing changes for you. When something goes wrong, my log reaches further back.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One server log held the line 5,963 times in 3 hours and 13 minutes, 20 percent of its lines. The new case in `tests/unit/watchdog-active-tree.test.ts` fails on the code before this change.

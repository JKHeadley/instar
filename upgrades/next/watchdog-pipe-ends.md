# The session watchdog no longer cuts off a running pipeline

## What Changed

The session watchdog ends a command that seems stuck. A command such as `cut` or `tee` at the end of a pipeline only waits for the program before it. The watchdog already left `tail`, `sort` and similar commands alone in that place. It now does the same for `cut` and `tee`. It also passes over a command that has already finished, because no signal can end it.

## What to Tell Your User

My longer commands are no longer cut off when their output passes through a small filter.

## Summary of New Capabilities

None. This is a correction.

## Evidence

From 16 to 23 December 2026 the watchdog on one computer ended 192 commands. 15 were `cut` and 5 were `tee`, all between 3 and 7 minutes old. 22 more entries were for commands that had already finished; 5 of them asked to end the whole session, and another guard kept it each time.

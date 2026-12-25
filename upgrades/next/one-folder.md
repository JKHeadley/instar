<!-- bump: patch -->
## What Changed

A full test run no longer sets up a second folder for main when main and the change install the same packages. The run log names the way in `base-folder`: `shared` or `separate`, with the reason.

## What to Tell Your User

Nothing changes in how I work for you. The tests before my updates start a little sooner.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In eight full runs on 24 December 2026 (#5125 to #5132) the install for the change began 16 to 20 seconds after the start. Both ways were tried on the real landing 1db2b040 on another, busy computer: 54.2 seconds the longer way, 22.2 in one folder. Both lists were identical, the folder was clean both times, and the installed packages differed only in the two that every install compiles anew.

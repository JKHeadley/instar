# One repeated line no longer fills the server log

<!-- bump: patch -->

## What Changed

At every check the server wrote one line for each session whose window runs a program other than Claude Code, for example Codex. The line is now written once for each session and program. How a session is judged is the same as before.

## What to Tell Your User

Nothing changes for you. When something goes wrong, my log reaches further back.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One server log of 4.2 MB held the line 9,476 times in 3 hours and 13 minutes, 31 percent of its size. The new case in `tests/unit/session-manager-is-session-alive-async-tristate.test.ts` fails on the code before this change.

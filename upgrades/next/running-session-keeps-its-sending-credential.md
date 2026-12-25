# A running session keeps its sending credential when the server restarts

## What Changed

Answers of a private conversation on Linux are no longer refused after the agent was updated while the conversation was running.

## What to Tell Your User

Nothing to do. Private conversations on a Linux machine go on answering when your agent updates itself.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One refused answer on 24 December 2026 on the Linux machine. The two changed tests fail on the old code and pass with this change.

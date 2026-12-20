## What Changed

Two test files that start real tmux sessions, session-lifecycle and session-management-e2e, now each run on their own tmux server, which is set up the way the product sets up its own (it stays up when its last session ends). Nothing in the product changes.

## What to Tell Your User

Nothing changes for you. A test that sometimes failed to start a tmux session under load should stop failing that way.

## Summary of New Capabilities

None. Test-only.

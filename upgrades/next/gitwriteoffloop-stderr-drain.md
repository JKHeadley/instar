<!-- bump: patch -->
## What Changed
When a git write that the worktree manager runs off the main thread fails, the error message now waits for git's error output to finish arriving before it is built, for at most 250 ms. Before, the message was built one turn of the event loop after git exited. On a loaded machine the last of git's error text could arrive later, so the message read `git worktree add failed (exit 3): ` with git's own words missing.

## Why
That lost text made `WorktreeManager-create-off-event-loop.test.ts` line 132 fail on three of five main runs on GitHub on 12 December 2026.

## What Stays the Same
A successful git write settles exactly as before. A failed write still stops git's helper processes first. The 250 ms bound exists because a helper that outlives git can keep the error pipe open; when it does, the message is built at 250 ms with whatever arrived.

## What to Tell Your User
Nothing needs telling. A failed worktree operation now reports git's real reason instead of an empty one.

## Summary of New Capabilities
No new capability.

## Evidence
The target test passed 8 of 8 locally on the author's machine, tsc exit 0. The exact head was screened on the line before landing.

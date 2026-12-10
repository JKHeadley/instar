<!-- bump: patch -->
## What Changed
When the reaper closes a session, it checks whether the session's folder holds uncommitted work, and if so it queues the session to come back and commit it. The agent's own home folder always holds hundreds of uncommitted agent-state files (memory, logs, settings), so every session working there was logged as "mid-work" and queued for a "commit your worktree" revival it could not act on. It was then closed again, revived again, and so on. The dirty-work check now skips the agent home folder itself. Worktrees inside it (for example under `.worktrees/`) are still checked exactly as before.

## Why
Since 9 December nine sessions in the agent home were caught in this close, revive, close loop, spending model time on a revival instruction with nothing to do.

## What Stays the Same
Sessions are still closed exactly as before; the closing rule is unchanged. A build worktree with real uncommitted changes still counts as unfinished work and is still queued for revival. Only an exact match on the agent home folder is skipped.

## What to Tell Your User
Nothing needs telling. This is an internal fix that stops wasted background revivals; nothing changes for the user.

## Summary of New Capabilities
No new capability.

## Evidence
Unit tests in `tests/unit/worktreeDirtyCheck.test.ts`: the agent home with a modified `.instar/MEMORY.md` is not dirty and git is never run; a worktree under `<home>/.worktrees/feat` with the same change is still dirty; without the exclusion the behaviour is unchanged.

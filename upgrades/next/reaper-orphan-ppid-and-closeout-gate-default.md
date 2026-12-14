<!-- bump: patch -->
## What Changed
Safer process clean-up. The clean-up that stops leftover tool processes no longer kills the tools of a session that is still running outside tmux, such as one started from the desktop app or a terminal. Only a process whose parent has gone is treated as left over. The check that stops a live session being closed over an out-of-date "this conversation moved" record is now on for every agent. It can only prevent a kill, never cause one.

## What to Tell Your User
Nothing to do. Two background clean-up checks became safer: one no longer stops helper processes that are still in use, and the other never closes a session that is still live.

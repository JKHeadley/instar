# One stop command no longer ends every session on a machine

## What Changed

A plain "tmux kill-server" on the shared server is refused and says how to stop an own server or one session. To stop the shared server on purpose, first run: tmux set-option -su 'command-alias[90]'.

## What to Tell Your User

A single stop command can no longer end the work of every agent on your computer by accident. You need to do nothing. If you really want to stop the shared terminal server, ask your agent.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Tried by hand on a private tmux 3.8 server on 26 December 2026: refused with error code 1 as a plain command, at the end of a command list and from inside a session; the session lived each time. The six entries tmux brings itself stayed. With real tmux: refused with an error code and the sentence, the session lives, also at the end of a command list; a server started anew refuses again; taken off by hand it stops; a private server stays stoppable; an entry somebody made at this place stays. With a stand-in: the shared path is recognised on macOS and Linux, four other paths are not; when the server cannot be told, the session starts all the same and one log line says so.

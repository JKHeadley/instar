# One stop command no longer ends every session on a machine

All agents on a computer do their work in windows of one program, tmux. That program has a command that ends everything at once: every window of every agent.

On 26 December 2026 at 11:49 exactly this happened. Somebody tried something out in a small separate tmux of their own and cleaned it up afterwards. The clean-up line named the separate one in a way that works everywhere except inside a session that already runs in the shared one. So the line ended the shared one, and with it the work of every agent on that computer. Nothing on the screen had warned.

Now the shared tmux refuses this one command. It answers with an error and one sentence: this server holds every session on this machine, and here is how you stop your own server or a single session. Nothing ends.

A separate tmux of your own can still be stopped as before. Ending one session works as before. The protection returns by itself: before each new session Instar looks whether it is there and puts it back when it is missing.

It is meant against accidents. Somebody who really wants to end everything can still do it: first take the protection off with one line, then stop the server. Ask your agent for that line. If the protection cannot be set on an old tmux, sessions start all the same and the log says once that it is missing.

To undo the change, revert it.

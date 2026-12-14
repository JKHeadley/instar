# Safer process clean-up: two kill rules made narrower (plain-language overview)

Instar runs clean-up jobs that stop processes nobody needs any more, so a machine does not fill up with leftovers. Two of those rules could stop things that were still in use. This change narrows both. Neither one adds a new way to kill anything.

First, the tool-process clean-up. Each Claude session starts helper processes for its tools. When a session runs inside tmux, Instar can see which session owns each helper. A helper with no tmux session above it used to be treated as a leftover and stopped once it was old enough. But a session started from the desktop app or a plain terminal also has no tmux above it, so its helpers looked like leftovers and were stopped while the session was still working, cutting its tools out from under it. Now a helper counts as a leftover only when its parent process is gone. On macOS and Linux an orphaned process is handed to process 1, so "my parent is process 1" is the reliable sign. A helper whose parent is still running is left alone. Real leftovers are still cleaned up exactly as before.

Second, the closeout check. When a conversation moves to another machine, the old machine closes out its session. If the record saying "this conversation moved" is stale or cannot be confirmed, closing the session would kill live work. A check exists that holds off in that case, but it was only switched on for development agents. Now it is on for every agent. It can only stop a kill, never start one. Anyone who wants the old behaviour can switch it off.

The tests cover both sides for the tool clean-up: a helper with a living parent is kept, and a helper whose parent is gone is still stopped. Undoing this is a single revert.

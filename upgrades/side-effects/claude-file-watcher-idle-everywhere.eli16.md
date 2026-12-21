# Idle Claude sessions no longer read as busy because of their file watcher

Instar often needs to know whether a conversation is busy. It looks at the programs running under the conversation's window. If an agent command is running there, the conversation counts as busy, and Instar will not close it, restart it, update under it or move it.

Claude Code now starts a small helper in every folder it works in: a git "file watcher" that notices when files change. It stays for the whole conversation, even when nothing is happening. Its outer shell looks like a running agent command. So every idle Claude conversation in a git folder looked busy, all the time.

A change that landed earlier fixed this only for account moves. Every other check still saw "busy":

- the tidy-up that closes abandoned conversations;
- the recovery check that decides whether a stuck conversation may be restarted;
- the update gate, which waits for busy conversations;
- the drain that waits for a conversation to go quiet before handing it to another machine.

Now all of them treat the watcher as idle.

The match is strict. It must be the watcher's exact command from start to end. A command with anything added before, inside or after it still counts as work. So does anything the watcher itself starts. A conversation that is really working therefore still reads as busy. A conversation in the middle of writing an answer, with no command running, was never protected by this process check. Other checks cover that case: processor use, the window's own status line and the conversation file growing.

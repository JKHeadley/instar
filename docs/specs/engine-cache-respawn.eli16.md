# Reading a session's engine again when it restarts (plain overview)

Instar runs each conversation in a terminal session with a fixed name, such as the Chief of Staff's. A session runs on one AI engine, Claude or Codex, and instar needs to know which one: the two engines need different steps to send a typed message, they show their prompt differently, and their sign-ins live in different places.

To avoid asking the terminal every time, instar remembers the engine for each session name. The trouble was that it never forgot. When the Chief of Staff was moved from Claude to Codex on 15 December, its new session kept the same name, so instar went on treating it as Claude. Messages were pasted with Claude's sending steps, which Codex ignores, so Justin's messages sat in the input box unsent. The automatic recovery that watches for stuck Codex messages was never switched on for it, because instar thought it was Claude. And when the conversation went quiet, the notice told Justin the Claude sign-in had run out, which was not true.

What changes: at the one place where instar creates every terminal session, it now forgets what it remembered for that name. The next time it needs the engine, it reads the new session's own setting. Nothing else changes: a session that keeps running is still answered from memory, and no account, sign-in or message is touched.

What already existed: the manual engine switch command already cleared the memory, but only on its own path. Moves made in other ways, such as a topic's engine setting applied at the next restart, did not.

Safeguards: the change only drops a remembered value; it cannot block or send anything. If it were wrong, undoing it restores the old behaviour, and a server restart clears the memory anyway. The decision for a reader is only whether this small correction should ship; there is no new setting or risk to weigh.

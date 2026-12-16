# Don't tidy up a session while it is working (plain overview)

Each conversation runs in a session with a limited memory, its context. When a session fills its context it gets stuck, and instar has a recovery step: first it types "/compact", which asks the session to shrink its memory and keep going; if that fails, it restarts the session fresh.

That recovery is meant only for a session that is really stuck. On 16 December it ran on three busy sessions, two on Codex and one on Claude. A text check spotted words like "context ... full" on their screens. These were most likely part of a message, not a real limit, and the recovery waited at first because the sessions were working. But it also has a 30-minute limit, meant for a session that shows no sign of life, and when that ran out it typed "/compact" anyway. Codex refuses "/compact" while it is in the middle of a task, so in one of the Codex sessions the command just sat in the input box. Every message sent to that session afterwards was pasted behind it, and twelve messages went unread until a person cleared the box. The recovery even recorded the attempt as a success.

What changes: before recovering, instar looks at the session's screen. While a task is running, both Claude and Codex show "esc to interrupt" at the bottom, and only then; instar looks only at the bottom lines, so an old message that merely mentions the phrase does not count. If that is showing, instar waits, no matter how long the problem has been noted, and it does not count the wait as a recovery attempt. The part that types "/compact" also checks the screen itself, never counts a busy or unreadable screen or Codex's refusal as a success, and the screen is checked once more right before any restart.

What stays the same: a session that is really stuck at its limit is idle, shows no "esc to interrupt", and is recovered exactly as before.

Safeguards: the change can only make instar wait; it never adds an action. Undoing it restores the old behaviour, and no settings or saved data change. There is nothing for a reader to decide beyond letting this correction ship.

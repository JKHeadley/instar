# Skip the "nothing found" wording check between sessions: the plain version

**What this is.** Before your agent sends a message, a check reads it for risky patterns. One pattern is wording like "nothing was found" or "there are none". It exists so you never receive an empty answer that the agent accepted without looking harder: when it sees that wording, it stops the message and asks the agent to check more sources first.

**What went wrong.** Your agent runs several sessions that report to each other all day. Between sessions, "zero rows matched" or "none of the three machines is free" are plain facts, not lazy answers. The check could not tell those reports apart from a message to you, so it kept stopping them. Each time, a session had to reword and resend, which slowed coordination.

**What already exists.** The script already had a careful test that recognises one documented form of message between sessions. It was built earlier so that handing a design document to another session would not be blocked.

**What is new.** A second, narrow test recognises any message sent to the server's own session-message address on this machine, in any common form, as long as nothing in the same command goes to a person. For those messages only, the "nothing found" wording check is skipped. The earlier test is not changed, and the new test is used for nothing else.

**The safeguards.** Messages to people through Telegram, Slack, the app, WhatsApp, iMessage or email keep the check exactly as before. So does any command that sends to a session and to a person together. Every other check stays on. If the settings file is missing or unreadable, the script falls back safely and never blocks or allows everything.

**What to decide.** Nothing for a person; this was already decided. It is one ordinary correction, checked once by a non-author, and it can be undone with one revert.

# An open chat shows that the agent is working

## What Changed

The newest page of a conversation, and an answer that brings only what is new, can now carry a small field that says: the session of this conversation is working, and this holds for ten seconds. The web chat then shows "Working…" under the newest message. Without fresh news the line goes away after that time. It also goes away at once when another conversation is opened or the person signs out.

The server decides from two things it already has. If the session itself reported the beginning or the end of its turn within the last ten seconds, that counts. Otherwise it takes the existing look at this one session, at most once in five seconds, however many pages ask. It never looks at all sessions, and helpers that run beside a session do not count.

In every doubtful case there is no sign: no session, an ended one, a session that waits for an answer to a question, another program, a computer that does not answer, or a failed look. The number in the field is always the same. A remaining time would have changed the answer at every look, and a phone would have loaded the page again and again.

## What to Tell Your User

When you have a conversation open in the web chat, a small line now says "Working…" while the agent is working. It goes away by itself. It tells you that the agent is busy, not that it has already read your last message.

## Summary of New Capabilities

The newest page of a conversation and the answer with only new events can carry `working` with `v` 1 and `freshForMs` up to 10000. The web chat shows "Working…" for that time.

## Evidence

To be looked at after the installation, on 4 January 2027 at 12:00 Pacific by the session that seals this change: one open conversation of a throwaway agent shows the line while its session works, and the line is gone at the latest ten seconds after the work has ended. Eight cases fail without the change, each on an assertion. The first keeps the turns of a session apart when a helper stops or a terminal is used again. The second changes the tag of an answer when work begins or ends, also when there is no new message, and leaves it steady in between. The third takes the sign only from the computer that holds the conversation and never from a remembered page. The fourth shares one look between two reads and drops its result when the session ended or was replaced. The fifth refuses both kinds of read as before to somebody without the right, and does not even look. The sixth builds the whole page against the started server: the line appears, goes away after its time, at a change of conversation and at sign-out. The seventh ignores helpers and words that are only typed into the input line. The eighth asks only the holder, only for a device, and still shows the history when the holder is silent.

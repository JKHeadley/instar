# The next session gets the whole message

When you write to the agent, your message is given to a running session. Sometimes a session ends before it has replied. The program notices that and starts a new one, so that your message is not lost. For this it remembers the message for a few minutes.

Until now it remembered only the first 200 characters. That is about three lines. The new session was given exactly this beginning as your newest message, and nothing told it that something was missing. Someone who wrote ten lines could get an answer to the first three. When you tap an answer to a question, the question stands first and your answer last, so it could be the answer itself that was missing.

This was seen on 28 December 2026 in a trial, not with a real message. Often the new session can read the rest in the history of the conversation, but in one of two trials it could not.

Now the program remembers the whole message. It lies in memory only, nothing is written to disk, and it is forgotten as soon as there is a reply. Everything else stays as it was: the message is handed on once, and only within ten minutes.
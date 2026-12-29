# A letter from a Codex session names the session that sent it

An agent can have several conversations open at once, and each runs in its own session. Any of them can write to another agent. To keep that from turning into a muddle, one session at a time is the voice in a conversation with another agent. If a second session wants to write there, its letter is kept back and it is told who has the voice.

That check needs to know who is writing. Sessions that run on Claude say so. Sessions that run on Codex did not. Codex starts the small sending tool with only a few of the session's settings, as a precaution, and the name of the session was not among them. So the tool sent the letter without a name. The server let it through, because a letter should not get lost over a missing name, and raised an alert. The check itself did not happen. Two sessions could answer the same agent, and each could say something different.

The repair is one setting at the start of a Codex session: it tells Codex to pass the session's name on to the sending tool. Only the name is passed on, no password and nothing else.

What stays as it was: a letter that really has no name, for example from a script, still goes out and still raises the alert. The rule about who has the voice, and how long, is unchanged.

Something else gets better with it. The server also uses the name to find the conversation a letter came from. So an answer from the other agent now finds its way back to the Codex conversation that asked.

What will be noticed: a Codex session can now be told that another session has the voice in a conversation, as Claude sessions are today. Its letter is then kept back for up to 90 seconds, the session is told and can send it again, and the other agent may get a short notice, at most one every five minutes. A Codex session that is already running gets the name when it starts the next time.

To undo the change, revert it.

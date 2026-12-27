# A Codex session started without a text accepts its first message

Some conversations of an agent run on Codex. The server types messages into the window of the running program and then looks into the transcript that Codex writes, to see whether each message was really taken.

Codex writes that transcript only with its first turn. Before the first message there is none. For a session that starts with a text this is solved: the server notes the text, types it, and finds the transcript afterwards.

But a session can also be started without a text. A new conversation from the dashboard starts like that. Then the server had nothing noted, found no transcript, and refused the first message, because it could not have checked it. So there was never a first turn, never a transcript, and every message was refused.

Now such a session gets a mark when it starts. The first message that arrives when Codex shows its input line goes the same way as a start text. It is noted, typed once, and the note goes when the message is submitted. The mark goes too. The second message is treated as always and waits until the first one is through.

A person may write while Codex is still starting. Until now the chat then showed an error during the first two minutes. Now the session is started again at once with that message. A message from another session is refused at that moment, as before, and its sender is told. If the typing breaks off in the middle, the sender hears that it failed, and the server does not type the same text again by itself.

Nothing changes for sessions that start with a text, for resumed sessions, for other engines, or for machines where this check is switched off. The change adds no setting. To undo it, revert it.

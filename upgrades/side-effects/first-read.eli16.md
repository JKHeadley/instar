# The first message of a Codex conversation no longer holds up the next ones

An agent can run on Codex. When you write to it, the server types your message into the session. Then it looks into the transcript, the file in which Codex writes down what happened, to see that the message was read and answered. Only then is the message done.

The server does not read the whole transcript each time. It remembers the place up to which it has read and goes on from there.

The fault was in how this place is set at the start of a conversation. The very first message creates the transcript, so the server can tie the message to the file only a few seconds later. If you wrote a second message in those seconds, the second one was tied first. It set the place to the end of the file. The first message and its answer stood before that place, and nobody ever looked there.

So the first message counted as unanswered, although the answer had been on your screen for a long time. Messages that followed could be held back behind it, for up to fifteen minutes. This was seen in a trial with invented people.

Now the server ties the first message before a second one may set the place. It then reads from the beginning, sees both answers, and nothing is held back.

A second small repair belongs to it. While the server runs, a person's message does not have to wait for an unread one. The server types it as soon as the input line has been empty for two seconds. It knew the time of the last typing only from memory, so after a restart it waited the full time. The time also stands in the record of the message, and now the server takes it from there.

Nothing is typed twice, and nothing is typed over a text that still stands in the input line. Nothing changes on your screen. To undo the change, revert it.

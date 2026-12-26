# A message you had stopped is not taken up again after a restart

When you write to your agent, the server notes the message as being worked on until there is an answer. If the server is restarted in between, it finds the note and gives the message to the agent again. So nothing you wrote is lost.

Now imagine you say stop while the agent is working. The session ends. But the note was still there, and nobody had answered your first message. After the next restart, for example because a new version came, the server could have given that old message to the agent again. Your stopped conversation would have begun once more, although you had not written anything.

We did not see this happen. We found it while reading every way in which a stopped conversation could come back.

Now the server first looks in its saved list of stops. If you stopped the conversation after that message, the note is closed and the message stays where it is, in the history. If you write something after the stop, it is worked on as usual.

This holds for messages from Telegram.

To undo the change, revert it.

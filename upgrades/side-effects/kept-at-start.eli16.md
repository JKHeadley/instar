# A message written while the session is starting reaches that session

An agent you talk to in Telegram does not run all the time. When you write to it after a pause, it first has to wake up. That can take a minute.

People often write a second message in that minute. Until now that second message did not reach the agent. Sometimes you read "Session is still starting up — please wait a moment.", which sounded as if it was safe. Sometimes you read that it was not delivered and had to send it again. The agent woke up, read your first message, and never saw the second one.

Now the second message waits at the door. When the agent is awake and has the first message, it gets the second one too, and a third if there is one, in the order you wrote them.

When the agent wakes up it also reads the recent conversation. If your waiting message already stands there, it is not given a second time. If there is more to it than your words, for example a photo, it is given all the same. In rare cases the agent can read a message twice. We chose that on purpose: the other way round, a message would be lost.

Sometimes waking up fails. Then you read that, as before, and the waiting message wakes the agent up again. If a message waited and really cannot be handed over, you now read that as well and are asked to send it again.

Two things stay as they were. If the whole server stops during that minute, what was waiting is gone. And a start that hangs for good hands nothing over.

If you write several messages while it starts, only the first one is answered with the line about waiting. The others wait quietly.

This is for Telegram. No setting changes and no screen looks different.

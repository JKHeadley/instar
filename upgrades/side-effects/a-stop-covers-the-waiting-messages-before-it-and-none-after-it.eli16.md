# A stop drops the messages that were waiting, not the ones written after it

Sometimes your agent cannot take a message at once, for example when it is busy. The message then waits in a line.

When you write "stop", the messages that are still in the line should go away. And when you write again later, the new message should arrive.

Both could go wrong. In one way of receiving Telegram, the line remembered that you had said stop, and never forgot it. A new message that had to wait was thrown away, until the server was started again. In the other way, your stop did not reach the line at all. An old message could still come out of it and start the work you had stopped.

Now the line looks at the time. What was in it when you said stop is thrown away, and you are told how many messages that were. What comes later is delivered.

This works the same in Telegram, in Slack and in the app, and also when the server is restarted in between.

One small limit: what counts is when a message enters the line, not when you wrote it. If a message is on its way for a moment and enters the line just after your stop, it counts as a later one.

To undo the change, revert it.

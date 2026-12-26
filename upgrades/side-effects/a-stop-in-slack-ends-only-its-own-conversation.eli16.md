# A stop in Slack ends only the conversation it was written in

Your agent can work in several chats at once: in Slack, in Telegram and in the app.

When you write "stop" in one Telegram chat, only the work of that chat ends. In Slack it was different. A stop in one Slack chat ended the work in all chats, also in those you had not meant. The answer even said that all sessions were ended.

And the server did not write that stop down. A check that runs every minute could think that the chat had died by accident, and start it again.

Now a stop in Slack does what it does elsewhere. It ends the work in the chat where you wrote it. The other chats go on. The server writes the stop down, so the chat stays quiet until you write there again. Messages of that chat that were still waiting are dropped, and the person who sent them is told.

The answer now says what really happened: the work was ended, it could not be ended, or nothing was running. If you wrote the stop in a thread, the answer stands in that thread.

This also counts when you write to a Slack chat from the phone app.

One thing to know: words like "stop everything" also end only the chat they are written in. This was already so in Telegram.

To undo the change, revert it.

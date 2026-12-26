# A stop given in Telegram still counts after the server was restarted

Your agent works in several chats. When you write "stop" in one of them, the work there ends.

The server also starts work by itself. It does that when something you ordered is late, or when a session died too early. Before it does, it asks: did somebody stop this chat? If yes, it leaves the chat alone.

But the server kept the answer mostly in its head. A server is restarted now and then, for example when a new version comes. After that its head is empty. The stop was still written in a file, but only one part of the server looked there. The other parts could have started your stopped chat again, although you had not said a word.

Now all of them look in the file. In Telegram a stop counts until you write in that chat again. In the app and in Slack it still counts only until the server is restarted, because the server does not look up your later messages there yet. For a project you can also press resume or reopen.

There was a second mistake close by. One way to end a single run could be used for a Slack chat. Then the server wrote down that everything was stopped, not only that one run. This is repaired too.

If the file cannot be read, the server says so once, in its own list of problems. Until that is repaired it uses what it has in its head, as it did before.

To undo the change, revert it.

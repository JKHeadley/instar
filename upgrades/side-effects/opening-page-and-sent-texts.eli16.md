# The dashboard says it is opening, a sent text leaves the saved list, and hand starts use the own Node

**Change class:** correction — corrects: observed: the dashboard showed a blank page while its files downloaded; on 27 December 2026 reading the code showed that the dashboard does not recognise the answer to a plain text in a Telegram conversation; on 27 December 2026 a server that was started by hand reported degraded health, because the shell used another major version of Node than the agent — surface: the first page of the dashboard and Send and Stop on the Chats page of the dashboard and the background start of a server from the command line

These three small changes share no file and are tested together.

On a slow connection the dashboard showed a blank page. Now the first page says that your dashboard is opening, and after ten seconds it says how to try again. It never reloads itself.

When you send a text from the dashboard into a Telegram conversation, the page keeps it until it knows that it has arrived. It could miss the answer and keep a message your agent had already received. Now such a message leaves the saved messages at once.

A server that you start by hand in the background now runs with the own Node of the agent when that works. Before, it took the Node of the shell, and after an update of Node parts of the agent no longer fitted.

To undo all three, revert the change.

## Show a message while the dashboard opens

When you open the dashboard on a slow connection, the first page says “Opening your dashboard…” while the rest downloads. If you still see that screen after ten seconds, it adds “Still waiting? Check your connection and reload this page.”

You can leave the page open while it loads. It never reloads itself. The message disappears when your dashboard or sign-in screen takes over. If this address cannot accept your PIN, the existing instructions for opening a secure address take its place.

For example, on a train the connection can slow down just as you open the dashboard. Previously you could see a blank screen while the browser waited for the files it needed. Now the first message is part of the page itself. It can appear as soon as that page arrives, even while the rest is still downloading.

If your connection drops before the first page arrives, the browser may show its own connection error. If you see the opening message for a long time, check that you are online and use your browser’s reload button. You still choose when to retry. The message cannot sign you in, approve a computer or send a request on your behalf.

To undo the change, revert it.

## A message your agent has already received leaves the saved messages

When you write a message on the dashboard, the page keeps a copy until it knows that the message has arrived. That way nothing is lost when the connection breaks.

To know it, the page looks for a number in the answer of the server. For a message with a file the server gives the number of the message. For a plain text in a Telegram conversation it gives another number, that of the event it wrote down. The page did not know this second number.

So it could happen that a message had long arrived, and the page still kept it. It asked again, up to seven times, and then put a note on it: please look at this one. A Stop could end in the same way, with the note that it may have reached the session.

Now the page knows both numbers. If the answer is a clear yes and carries one of them, the message is off the list at once.

The page stays careful. An answer that only says "taken, not finished yet" is not enough. Neither is a yes without any number. In both cases the message stays saved, as before.

To undo the change, revert it.

## A server started by hand uses the Node of the agent

Your agent has its own engine, a program called Node. Some of its parts, such as its memory on disk, are built to fit exactly this engine.

Your computer can have another engine of the same kind, for its own use. When somebody started the agent by hand, it took the engine of the computer. As long as both were the same, nobody noticed. After an update they were different, and the parts no longer fitted. The agent ran, but it said that something was wrong with it.

Now a start by hand looks for the agent’s own engine first. It asks it once: do you run? If it answers within three seconds, the agent starts with it. If it is missing or broken, the agent starts with the engine of the computer, as before.

The automatic start already did it the right way. Only the start by hand was different.

To undo the change, revert it.

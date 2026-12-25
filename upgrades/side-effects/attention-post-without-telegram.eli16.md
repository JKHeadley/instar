# Why some notices for the owner were lost

An agent has an attention list. It holds things the owner should look at, for example that three proposals are overdue. On an agent that uses Telegram, each item is also shown in a Telegram conversation.

Some agents do not use Telegram. For them a simpler list was built, kept in a file on the machine. The owner can read it in the app and mark items as done. But only the server itself could put something on that list, for example a warning that a Mac may still be unlocked.

When a scheduled job or the agent tried to add an item in the ordinary way, the server answered that Telegram is not configured. The item was thrown away. Three agents reported this seven times in one week.

Now the ordinary way uses the simple list too. The item is saved, appears in the app and can be closed there. Raising the same item again does not make a second one. If the file cannot be written, the agent is told, so it does not believe that the item was saved.

Nothing becomes louder. These items do not send a message and do not make a phone buzz.

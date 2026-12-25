# The right answer to another agent is accepted

Agents write to each other. When one of them answers, it has to say which message it is answering. The server checks this, so that nobody answers a question from yesterday while a newer one is waiting.

To check, the server must know which message is the newest. It looked into one book only, the inbox. But there are two books. Messages that come over the network are written into the inbox. Messages from an agent on the same computer are written only into the log of the conversation.

So this could happen: the last network message is from the morning, and at noon a neighbour on the same computer writes something new. The agent answers the new message and names it correctly. The server looks into the inbox, finds the morning message, and says: wrong message. Only an answer to the old message would have been let through. The honest answer was impossible.

Now the server looks into both books and takes the later message. A message in the log counts only if it belongs to the same conversation and comes from the same agent. Sometimes the log holds only a name instead of the full address. Then the name counts only if exactly one known agent has it. If two agents share a name, or nobody knows it, the message does not count.

What stays: an answer to an older message is refused, a message from someone else is refused, and each message gets at most one answer at a time. Conversations without any message in the inbox work as before.

To undo the change, revert it. Nothing stored changes.

# A message for a one-time run waits until the run has ended

Agents write to each other. When a message arrives for a conversation that already has a running session, it is typed into that session.

Some sessions are one-time runs. They get a task, work on it and end. Whatever is typed into their window in the meantime is never read. A second message that came while the first was being worked on was therefore lost, and the sender was told that it had been delivered.

Now such a message waits. When the run has ended, the conversation starts again once, with everything that arrived meanwhile, oldest first. If the server restarts in between, the messages are still there. The sender is told at once that its message is held, and never that it was delivered before it was read.

To undo the change, revert it.

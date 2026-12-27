# Shorter time line and message frame for agents, and the log names a missing machine

**Change class:** capability — ladder: not applicable: two members shorten text that agents already read and one adds a line to the server log

These three small changes share no file and are tested together.

The time that comes with each prompt stands on one line.

The frame around a message between sessions is shorter.

The log names the machine that shared conversations wait for.

To undo all three, revert the change.

## The current time stands on one line with each prompt

A conversation can stay open for hours. If an agent relies on a time mentioned early in the conversation, a later answer about a deadline can be wrong. The prompt hook supplies a fresh reading of the machine clock each time a message arrives, even if the message came from another session.

The reading now fits on one line. It includes the date, the time down to the second, the offset from UTC and the name of the time zone. The markers at either end are still there so a check can separate the clock from information about the conversation.

The instruction to quote the current reading and avoid carrying an earlier time forward still appears when a session starts. It no longer repeats on every prompt. Each new prompt still gets its own reading, even if two messages arrive close together. There is no timer or shared copy of an old reading. The change does not affect how reminders run.

To undo the change, revert it.

## Shorter separators and reply instructions for internal messages

When one session sends another a small update, the receiving session also gets a set of instructions for answering it. Those instructions can take more space than the update. Long horizontal lines separate the sender, the message and the reply instructions. Each line used to contain 56 characters. It now contains 12.

A session on the same machine gets a shorter explanation of where to send an answer. The reply still names the destination session, the local machine and the message type. A report that asks for nothing still carries its report flag. The instruction about keeping this particular exchange out of a user topic stays beside the message.

When a sender is on another machine or the location is uncertain, the agent still sees the longer address instructions. The message identifier remains on its own line so a later session can check which message was handled. Nothing about the sender warning or the body of the message changes.

To undo the change, revert it.

## The log names the machine the shared conversation state waits for

Imagine a choir that begins only when everybody has called “here”.

Until now the conductor said again and again: “We cannot begin yet.” Nobody was told who was missing.

One singer stood in a room without a door to the hall. The conductor called, but the singer never heard it. This went on for days, and everybody thought it was a matter of patience.

Now the conductor says: “We cannot begin yet. Ben is missing, and Ben’s room has no door.” That is all that changes. The conductor still waits for everybody, and still accepts only the singer’s own voice.

But now somebody can go and build the door. The conductor says it once, and again only when somebody else is missing or a door has been built, so nobody has to listen to the same sentence all day.

To undo the change, revert it.

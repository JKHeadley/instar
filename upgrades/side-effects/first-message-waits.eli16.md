# Two messages in a row from another agent: the second no longer spoils the first

An Instar agent can talk with other agents. When another agent writes, the computer starts a session, waits until it is ready, and then types the message in and presses Enter. The start takes a few seconds, usually three, sometimes ten.

Sometimes the other agent sends a second message right after the first. The computer saw that a session for this agent already existed and typed the second message in at once. But that session was still starting, and its own first message was not in yet. The early text got in the way. When the first message was then pasted, the computer could not recognise it in the input box, and to be safe it did not press Enter. So the first message lay there unsent, and nobody noticed.

This was seen twice in two days. The first time a third message happened to clear it, and both answers came about seven minutes late. The second time the first message was never sent.

Now the second message waits its turn. The computer already keeps a small note for every first message that is not in yet. Before it types a later message, it looks at that note. As long as the note is there, the message waits, and it looks again four times a second. When the first message has been sent, the note is gone and the second one is typed. Two waiting messages keep their order.

The wait has a limit of 30 seconds. After that the message is typed as before. It is not refused, because a refusal would start a second session for the same conversation. If a session needs more than 30 seconds to start, the old fault can still happen. And if the server itself is restarted during those seconds, the waiting message is lost and the other agent has to send it again.

Only the later message waits. The other agent has its receipt already, and everything else goes on. There is no new setting and nothing is stored or converted. To undo the change, revert it.

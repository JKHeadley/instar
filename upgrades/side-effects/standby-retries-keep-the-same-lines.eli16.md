# Messages added during a retry reach the standby copy

A second computer can keep a copy of your conversation so it can take over later. You do not need to change any settings.

Suppose the first computer sends two messages together. The second computer saves them and sends back a reply, but that reply never arrives. While the first computer waits, you write a third message. Previously the first computer could send all three messages again under the original number. The second computer had already seen that number and could ignore the whole delivery. The first computer could then count your third message as copied even though it was missing.

Now the first computer repeats the same two messages under the original number. Once it gets a reply, it sends the third message under a new number on its next pass. If the second computer is about to take over, the first computer makes that extra attempt right away.

The first computer keeps the pending messages in memory until it gets a reply. Restarting it clears that temporary copy. The existing warning about an outdated copy still applies. We reproduced the problem in tests. The records we checked could not tell us whether anyone lost a message in use.

To undo the change, revert it.

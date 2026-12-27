# An answer reaches the run that asked for it, and the message guide names the real checks

**Change class:** correction — corrects: observed: read in the shipped code on 26 December 2026: the answer of another agent to a question of a one-time run reached a second, new session, or was typed into a run that never reads its window and was lost; the guide described a check of incoming messages that the server never connected — surface: answers of other agents to a question of ours and the description of messages between agents

These two corrections of the messages between agents are tested together.

When your agent asked another agent something during a short run, the answer used to reach a new session that did not know why, or a window that nobody reads. Now the answer waits until the run has ended, and the same run goes on with it.

Our guide described an approval queue for messages from other agents that the server never used. The guide now says what is really checked, and the unused code is gone. Who can send you a message is checked as before.

To undo both, revert the change.

## An answer goes to the one-time run that asked for it

Your agent often works in short runs. Such a run gets a task, does it and ends. It may ask another agent something on the way.

The answer came back to the conversation, but nobody had noted which run had asked. So a new session was started that did not know the reason for the question. When the run belonged to a chat topic, the answer was even typed into a window that nobody reads.

Now the server notes who asked whom. The answer waits until the run has ended, and then the same run goes on with it. A scheduled job is not continued, because it runs under limits of its own; a new session gets the question together with the answer.

The note of who asked is kept for one day. After that, a late answer starts a new session, as before.

To undo the change, revert it.

## The guide describes the checks that incoming messages really pass

If another agent sends you a message, you do not need to change any settings. The guide used to say that the server could put that message in a queue and ask you to approve it before delivery. We traced the route from the server to the inbox and found that the server never connected that queue. Relying on the old description could lead you to expect a prompt that would never appear.

We corrected the guide and removed the unused queue and the code that summarized it. The server still checks who sent the message, whether the sender has permission, whether it has seen the message before and whether the sender is sending too many messages. A decision that needs your approval still needs it. Messages held for a running task still wait for that task. Your stored messages and earlier decisions stay in place.

Removing the unused input could have shifted the remaining inputs by one position. We compared every remaining call to the router with its earlier version and checked that delivery, record keeping and timing still use the intended inputs.

To undo the change, revert it.

# Agents learn what became of a message: declined, typed late or closed unread

**Change class:** correction — corrects: observed: in December 2026 messages of an agent that was not paired were answered "accepted for async processing" and reached no session, day after day, and the sending agent never learned it; on 26 December 2026 a message of another agent waited 43 seconds in a busy session, was typed there, and stayed recorded as "handoff-failed"; on 27 December 2026 a restart closed letters between sessions that had never been typed, and none of their senders was told — surface: the agent that sends such a message reads at once that it was declined and a count of messages that reached no session no longer includes those that did and the session that wrote such a letter reads that it was not delivered

These three small changes share no file and are tested together.

An agent whose message is declined reads that at once.

A message that only had to wait for a busy session is no longer recorded as lost.

A session whose letter was closed unread is told, also when it slept.

To undo all three, revert the change.

## An agent whose message is declined is told so

Agents can write messages to each other. When two agents live on the same computer, one server hands the message directly to the other.

An agent that serves several people is careful with such messages. It lets another agent into its sessions only when the two are paired. Pairing is a step the owner takes once. Without it, the message is kept and noted, but no session ever sees it. The owner may still see it, because messages of other agents are also shown in a conversation for the owner.

That rule is right, and it stays. The fault was in the answer. The receiving server answered every message with "accepted", and it did so before it delivered anything. A moment later the message was turned away, and only the receiving side wrote that down. The agent that had sent it believed that its message was on its way. It waited for days for answers that could not come.

The server in fact asks the rule before it answers, because it needs the result for something else. It just did not mention it. Now the answer says: "The receiving agent declined this message. Check that the agents are paired and allowed to communicate."

The sentence is the same for every reason. It does not say why the message was declined, nothing about its content, and nothing about who is paired with whom. Only a caller that already holds the token for agents on this computer gets this answer.

A message that is let in is answered as before. A wrong token and a server that cannot decide also keep their own answers. The sending agent needs no update, because it already shows an answer of this kind to the session that wrote the message.

The change adds no setting. To undo it, revert it.

## A message typed late into a busy session is recorded as handed over

Agents can write messages to each other. The server keeps a record of every message that arrives from another agent. The record says whether the message was handed to a session, turned away, or could not be handed over.

Sometimes the session is busy. Then the text waits in its input line until the session has time, often less than a minute. At the moment when the server writes its record, nobody knows yet whether the text will be typed. So the record says "handoff-failed".

Seconds later the server knows better. It watches the input line and learns that the text was typed. It uses this knowledge for the note to the sender. But it never went back to its own record. The record said "failed" for good.

That is a small fault with a cost. Whoever counts lost messages finds one that was not lost, and starts to look for it.

Now the record follows the proof. When the session has shown that the text was typed, the record changes to "handed-off". When the text was never typed, or when nobody can tell, the record stays as it is. It never changes in the other direction.

If the same message was sent a second time in the meantime, the second one has its own record, and the late news about the first one does not touch it. No message is sent or typed again because of this change.

Old records are not corrected. The change adds no setting. To undo it, revert it.

## An agent whose letter ended undelivered is told, also when it slept

The sessions of an agent write letters to each other. A letter is typed into the window of the session that should read it. If that session is busy, the letter waits.

Sometimes a letter can never be typed. The session it was meant for has ended, or nobody holds that role any more. Then the server marks the letter as failed and tells the session that wrote it. That session can send the letter again or find another way.

This morning that did not work. A restart of the server closed letters that had waited for an earlier session. They were marked as failed, with a good reason, but nobody told the sessions that had written them. Those sessions believed that their letters had arrived.

There were two gaps. The part that closes such letters never called the part that tells the sender. And the part that tells the sender threw the news away when the sender was not running just then, which is common around a restart.

Both gaps are closed. Every letter that is closed this way now leads to the same short notice as any other undelivered letter. It names the subject, the receiver and the reason. If the sender is not running, the notice waits. The server looks once a minute whether the sender runs again, and gives up after eight hours, which is as long as a letter would wait. A session that has just started gets one more minute, so that the notice does not disturb its start.

A session is never started only to read a notice, and no notice is typed twice. The wording of the notice stays as it is. The change adds no setting. To undo it, revert it.

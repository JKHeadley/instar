# One agent reply can name all it answers, and the conversation is read before a repeat

**Change class:** capability — ladder: not applicable: an exact reference and the records of a conversation extend the existing accounting of messages between agents without a new trigger, permission or way of sending

These two small changes are tested together.

An agent may ask two questions and get one reply that answers both. Until now the reply could name only one of them, and the other could be asked a second time. Now the reply can name each message it answers, only within the same conversation with the same agent.

A receipt says that a message arrived, not that it was answered. Until now the server could mix up the two and send a question again. Now it looks into the conversation first. If it cannot tell, it does not repeat the question and does not call the other agent silent. Repeats are off by default, so this matters only where somebody switched them on.

To undo both, revert the change.

## One agent reply can name all the questions it answers

An agent may ask two questions and receive one reply that answers both. Until now, a reply could name only one earlier message. The other question could stay in the waiting list and be asked a second time.

The sender can now name each message it answers, alongside the one reference already used to authorize the reply. The server checks that every listed reference stays with the same proven peer and the original conversation. A reference cannot open another conversation or change who receives the answer.

Only exact eligible matches are settled. A missing or previously settled extra question does not stop another valid match. If the list is malformed or crosses conversations, none of it settles anything. The first eligible selections are saved before changes are made, so a restart or another copy of the same message cannot silently choose a newer question. Recovery also recognizes each recorded reference, avoiding a second answer to a question already covered.

To undo the change, revert it.

## Check the conversation before repeating a message

An agent can receive two questions and send one answer that names only one. A delivery receipt says that a message arrived; it does not say the question was answered. This repair keeps those facts separate.

Before repeating a message or reporting silence, the server checks authenticated conversation records and saved resend identities. An exact answer settles only the named question. An exact receipt stops retries of the delivered message while leaving the question waiting for its answer.

If a reply or receipt has no reliable reference, earlier questions in that same conversation are uncertain for automatic retry and silence claims. Nothing is assigned to the oldest row or inferred from message text. A later question is not covered by an earlier receipt. Automatic receipts now name the admitted incoming message itself, so a lost first question remains eligible for retry when only the second question arrived. Restart preserves the saved accounting.

To undo the change, revert it.

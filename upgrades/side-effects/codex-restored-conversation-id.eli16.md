# A restored Codex conversation accepts messages again

Instar can check that a message it typed into a Codex conversation really arrived. To do that it reads the conversation's transcript, a file named after the conversation's id. If Instar does not know the id, it refuses to type at all, because it could not tell whether the message arrived.

Codex tells Instar the id when the conversation takes its first turn. That is fine for a brand new conversation: its very first message has a special allowance. A restored conversation did not have that allowance. Instar started it, wanted to type the first message, did not know the id yet, and refused. With no first message there was no first turn, and with no first turn the id never came. The conversation sat there, running and silent, and refused everyone.

But Instar did know the id. It had just used it to restore the conversation. Now it writes the id down just before it types the first message, once Codex shows that it is ready. It waits for that on purpose: with the id written down earlier, another message could be typed while Codex is still loading, and be lost.

One more safeguard: it writes the id down only if it can find that conversation's transcript in the place the session will use. If the file is not there, nothing is recorded and the older behaviour stays, which restarts a conversation that never got going.

The check that messages arrive has not been loosened. A conversation without an id or a transcript is still refused.

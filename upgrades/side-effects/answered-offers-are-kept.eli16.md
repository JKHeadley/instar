# A yes to work the agent offered is kept as a request, and an unused receipt rule is gone

**Change class:** correction — corrects: observed: on 27 December 2026 the installed question was asked again about twelve yeses to work the agent had offered, and none became a request; after #5431 the record of sent messages still held 45 lines that nothing calls — surface: a yes to work the agent offered stands in the record of requests, with the agent's own words beside it and the unused lines are gone, and how a reply is handled stays the same

These two small changes share no file and are tested together.

When you said yes to something the agent offered, the record kept it as a mere answer and nobody checked whether the work was done. Now such a yes is a request like any other, with the piece of the agent's message beside it, marked as the agent's words.

An old, unused rule for confirming messages between agents is removed, so that nobody can pick it up again by mistake.

To undo both, revert the change.

## A yes to the agent's offer is kept as a request

The agent keeps a record of what its owner asked for, and checks every day whether it was done.

Often the owner does not ask, but says yes. The agent writes "Shall I water the garden every evening?" and the owner answers "Yes". That is work to do, just as if the owner had asked for it. But the record kept such a yes as an answer to a question. It then stood on no list, and nobody looked whether the garden was watered.

There were two reasons. The question to the judge had no place for a yes that starts work. And the judge saw only the beginning of the agent's message, while the offer usually stands at the end.

Now a yes that starts work is a request like any other. The record keeps the owner's "Yes" exactly as it was, and beside it the piece of the agent's message that it answers. That piece is always marked as the agent's words, so nobody can take it for the owner's.

If the agent offered two things and the yes does not say which, the record names both and picks none. A yes to a sign-in, a code or "leave it as it is" stays an answer.

The record starts nothing by itself. What needed the owner's approval before still needs it.

To undo the change, revert it.

## An unused way of confirming a message is removed

When one agent writes to another, it keeps a small record: sent, waiting, received. A reply is the proof that the message arrived.

There used to be a simple rule for that. If any reply came in the same conversation, the oldest waiting message counted as received. Nobody asked who had replied. With two agents that is fine. With three agents in one conversation, the wrong one could answer, and the message would look received although its real recipient had never seen it.

That rule was replaced by a better one, which looks at who answered and which message they meant. The old rule stayed behind in the program. Nothing used it any more, but it was still there, ready to be picked up again by mistake.

Now it is gone. Nothing else is different: no stored message changes, no message is sent twice and no setting moves. One new test shows the case with the wrong agent: its answer confirms nothing.

To undo the change, revert it.

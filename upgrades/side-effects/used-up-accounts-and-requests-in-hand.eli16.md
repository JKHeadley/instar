# Work goes on when a Codex account is used up, and a request in hand has an owner

**Change class:** correction — corrects: observed: Running Codex sessions stayed refused at their usage limit while another Codex account of the same agent had room.; The daily list of requests nobody has named requests that a running session already had, with a day, because the review could see only cards, promises and project sessions. — surface: a conversation that works in Codex and the daily review of what a person asked for

These two small changes share no file and are tested together.

A taxi runs out of fuel, and a second one stands ready at the corner. For one kind of taxi somebody already watched the fuel lamp and let the guest change over. The other kind has a lamp of another colour, and nobody knew it, so the guest sat and waited. Now that lamp is known too. Before the change somebody looks once more whether the tank is really empty.

In a shared workshop the open repairs are read out every evening. One bicycle was read out again and again as belonging to nobody, although somebody had it on the bench and wanted to finish it by Saturday. Now a note hangs beside the list with a name and a day. The note does not repair the bicycle. When the day passes, or when the person leaves, it is read out again.

To undo both, revert the change.

## A running Codex session at its usage limit moves to an account with room

An agent can have several accounts for the same program. Each account has a usage limit. When one is used up, the program refuses to go on until the limit is over.

For Claude the agent already had a way out. Its server sees the line about the limit on the screen, looks for another account with room, and moves the running session there. The conversation goes along.

For Codex the same way was built too, but it never began. The server did not recognise the line that Codex writes. So a session stood there and refused every message, although another account of the same agent had plenty of room. We have seen conversations that stayed refused like that.

Now the server knows the line of Codex as well. It takes about ten minutes, because the server first asks for a fresh reading of the account and moves the session only when that reading confirms the limit. Then the session starts again under the other account, with its conversation and with the message that was refused.

The server must not be fooled by the same words in a letter or in a test. Codex writes its own line at the very left edge of the screen. Everything it only quotes is moved in a little. So only a line at the left edge counts, and only if no work follows it.

If no other account has room, the session waits, as it did before. Nobody gets a message that promises something untrue.

We tried it once with the real program, on an agent made only for the trial, with invented accounts. The session was refused, moved by itself after eleven minutes, and answered the next message. A stand-in took the place of the model, so we have not yet seen a real model finish an interrupted task this way.

## A request that a session holds with a day is not called ownerless

Mia's family keeps a board in the kitchen. Everybody writes wishes on it, and every evening grandma reads out the wishes that nobody is taking care of.

One evening she reads: “Repair the bird house. Nobody!” But Ben has had the bird house on his workbench for two days and wants to be done by Saturday. He told his sister, but he wrote it nowhere. So grandma reads it out again the next day, and the day after that.

Now a small note hangs beside the board. Ben writes: “Bird house, Ben, until Saturday.” Grandma looks at the note first and does not read the bird house out any more.

But a note is not a repaired bird house. If Saturday passes, the note no longer counts. If Ben goes away, it does not count either. And if Mia writes “please blue!” under her wish, Ben has to say once more that he has it. In all these cases grandma reads the wish out again until somebody really has it.

To undo the change, revert it.

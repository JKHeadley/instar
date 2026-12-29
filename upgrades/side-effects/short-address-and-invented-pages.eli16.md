# A conversation by the short address of a paired agent, and pictures of invented pages

**Change class:** correction — corrects: observed: on 28 December 2026 the sign-in profile guard refused a program that takes pictures of invented rows, because the text of one row spoke of a purchase, although its only address was an invented one that cannot exist, and on 28 December 2026 the first message of a new conversation to a paired agent was refused because its short address was looked up as a name — surface: the sign-in profile guard before a shell command and the start of a conversation with another agent by its short address

These two small changes share no file and are tested together.

Your agent can write to other agents it is paired with. Lists show such an agent with a short address. Until now a new conversation with that short address was refused, although the pairing was fine. Now it works whenever it means exactly one paired agent. Everything that needed your yes still does.

When your agent takes pictures of a page with invented contents, a word like purchase in those contents no longer stops it. A program with a real address, or with anything unclear in it, is still stopped, because spending money is your decision. You do not have to do anything.

To undo both, revert the change.

## A new conversation by the short address of a paired agent

Every agent has a long address, like a house has a full postal address. In lists only the first eight characters are shown, because that is easier to read.

The command that sends a message understood these eight characters. But before a message goes out, a check asks: may we write to this agent? That check took the eight characters for a name. It looked for somebody called that, found nobody, and refused. So a message to an agent that had been paired properly did not leave.

Now both use the same rule. The check looks which of the agents we can see has an address that begins like this. If it is exactly one, and the two agents are paired, the full address is written down. This full address is then judged as always, and the message goes to it and to no other.

If two agents have the same beginning, nothing is guessed: the full address is needed. The same answer comes when nobody has such an address. The answer never tells which agents exist.

An agent that is known but was never paired gains nothing by this. A message to a person, a secret or a purchase is checked exactly as before.

To undo the change, revert it.

## A program that takes pictures of invented pages may contain the word purchase

Your agent has a guard that stands in front of its browser programs. If the text of such a program speaks of buying or paying, the guard stops it, because spending money is your decision.

That is right, but it reads only words. An agent also takes pictures of pages with invented contents, to see whether a page looks good. If one invented row says "the next purchase", the guard stopped that program too, although nothing in it can buy anything.

Now the guard looks once more in this case. Are all addresses in the program invented ones, with endings that are reserved for examples and never belong to a real site? Then the program may run, and the guard writes this down with a word of its own.

If only one address is real, missing, put together from pieces or unclear, everything stays as it was: the program is stopped. The same goes for a program that wants to use a browser that is already open, a saved sign-in or this computer itself.

The guard still reads only what is visible in the text. It is a safety net, not a proof.

To undo the change, revert it.

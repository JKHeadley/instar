# One notice about work copies, and own pages are known

**Change class:** correction — corrects: observed: from 2026-12-18 to 2026-12-25 one agent opened 23 separate notices about the same misplaced work copies, and a report of 2026-07-21 (fb-5fdb13ae), still so on 2026-12-25, says that the message check does not know the address of our own published pages — surface: the notice about work copies and the check before a message is sent

These two small changes share no file and are tested together.

An agent sometimes asks or warns although nobody did anything wrong. Here were two such cases. When work copies lay in the wrong place, it opened a new notice each time the list changed a little, until 23 notices about the same thing stood in a row. And before it sent a message, it doubted links to pages it had published itself, because the name of that service was misspelt in its list.

Now there is one notice, and it is brought up to date when the list changes. The right name of the service stands in the list, and only that exact name counts. Any other unknown link is still questioned.

## One notice about misplaced work copies

Agents work in copies of the source text. These copies should lie in the agent's own home, because a protected session may otherwise lose access to its work. So the server looks now and then for copies that lie elsewhere and tells the owner.

Each notice needs a name, so that the list knows whether it has seen it before. Until now the name was made from the whole list of misplaced copies. If one copy came or went, the name was a different one, and the list took it for something new. So the same condition filled the list: 23 notices in a week. The older ones still showed old numbers.

It is like a neighbour who puts a new slip in your letterbox each time a bicycle in the yard is moved, instead of keeping one slip up to date.

Now the notice has one fixed name. When the list changes, the open notice gets the new list. If you have closed it and the condition is still there, it opens again as the same notice. If you said that you will not do it, it stays quiet for the usual time.

Agents without a messenger write the condition into a file. There every changed list is still written down once, as before.

What does not change: which copies count as misplaced, and how often the server looks.

To undo the change, revert it.

## The message check knows the address of own pages

Before an agent sends you a message, a small script reads it. One thing it looks for is links that nobody knows. An agent sometimes makes up a link that looks right and leads nowhere, or to a stranger. So an unknown address is questioned first.

The script has a list of addresses that are fine. When an agent publishes a page for you, that page stands on telegra.ph. But the list said telegraph.ph, with two more letters. That is another address, and it is not ours.

So the script questioned true links to your own pages and would have waved through a wrong one. It is like a doorman with a misspelt name on his list: he sends the guest away and lets a stranger in.

Now the right name is on the list and the wrong one is gone. The script compares the whole name of the host. An address that only contains the name somewhere is still questioned.

Agents that already run get the new script with their next update, because the update writes this script freshly each time.

What does not change: links that a tool has just shown are accepted as before, all other checks of the message are the same, and the script never opens a link.

To undo the change, revert it.

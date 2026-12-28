# Saved defaults hold for topics made in Telegram, a yes survives a restart, unknown names are refused

**Change class:** capability — ladder: not applicable: it carries out a default the person saved, only for new topics that person makes, and does nothing without a saved default

These three small changes are tested together.

A person can save with which engine and model new topics start. That held only for topics made in the dashboard. Now it holds for topics made in Telegram too, before the first answer comes.

The agent asks before it changes a setting. If the server restarted before the yes came, the question was forgotten. Now the question is kept in a small file, and one yes changes the setting exactly once.

An agent can write to another agent by name. When nobody had that name, the server asked the owner to approve the message, although it had nowhere to go. Now it says at once that the name was not found and that nothing was sent.

To undo all three, revert the change.

## A topic you make in Telegram starts on the engine and model you saved as default

Imagine a kitchen where you once said: my new cups shall always be blue.

When you ask for a cup at the counter, you get a blue one. But when you take a new cup from the shelf yourself, it is grey. You have to go back and swap it, every time. There was even a note on the wall: blue only at the counter.

Now somebody looks when a new cup leaves the shelf. If you said blue, it is made blue before the first drink is poured into it.

Cups that already stand on the table stay as they are. If you painted a cup red yourself, it stays red. If a stranger takes a cup, nothing happens. And if you never said blue, nothing changes at all.

Each house keeps its own wish. If you have two houses, the second one uses what you said there.

If the kitchen is closed at that moment, nobody sees the cup leave, and it stays grey, just as today.

To undo the change, revert it.

## A yes to a settings question counts, also when the server restarted in between

Imagine you ask a friend at a shop to paint your bicycle blue. The friend says: “Blue, are you sure?” and writes the question on a piece of paper on the counter.

Then the shop closes for a minute to sweep the floor. The paper is thrown away with the dust.

You come back and say: “Yes!” The friend looks at you. “Yes to what?” You have to start again from the beginning.

Now the friend puts the paper in a small drawer before sweeping. When you come back and say yes, the friend opens the drawer, reads the question, and paints the bicycle blue.

Before picking up the brush, the friend makes a tick on the paper. So if the shop closes once more in the middle, nobody paints the bicycle a second time because of the same yes.

The paper only counts for half an hour. After that it goes in the bin, and the friend asks you again. And if your bicycle was taken to another shop in the meantime, the paper does not count there either.

Only your own yes to exactly that question counts. Nothing about that is different from before.

To undo the change, revert it.

## A message to an agent name nobody has is refused in plain words

An agent can write to another agent by name. Until now, when nobody had that name, the server did not say so. It asked the owner to approve the message. The owner could say yes, and the message still had nowhere to go.

Now the server looks at the contacts that are available on this machine first. If a new message names somebody who is not there, the agent reads: the name was not found, nothing was sent, no approval was requested, check the name or use the full address.

The server is careful before it says that. If one of the two lists is damaged or incomplete, it does not claim that a name is missing, and everything goes as before. The same holds when two agents share the name.

An agent that this session cannot see in its contacts gets the same answer as a name that does not exist. So the answer does not tell who else is known here.

To undo the change, revert it.

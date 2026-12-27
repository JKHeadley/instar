# A name is found at once and the first list is complete

**Change class:** correction — corrects: observed: on 26 December 2026 the server stood still in 58 lookups of a name for more than a quarter of a second each and for 28 seconds together; on 27 December 2026 three cases with invented conversations showed that the first list after a server start gives app conversations without their parent; the second read had it — surface: the lookup of a name in the memory of the agent and the first list of conversations after a server start

These two small changes share no file and are tested together.

When your agent sums up a conversation, it looks up each name in its memory. It used to read through all memories of that kind for every name, and the server answered nobody meanwhile. Now it goes straight to the name.

After a restart, the first list of your conversations now shows app conversations under the conversation they belong to. It may take up to one second longer for this.

To undo both, revert the change.

## A memory is found by its name at once

Think of a big card box with a card for every person and thing somebody knows. The cards lie in the order in which they were written.

Whenever a name came up in a talk, the keeper of the box took the first card, read the name, put it back, took the next one, and so on through the whole box. While doing that, the keeper heard nobody. Whoever knocked had to wait.

On one day that happened 58 times for longer than a quarter of a second, and 28 seconds together.

Now a list of all names in the order of the alphabet hangs beside the box. The keeper looks at the list, finds the name at once and goes to the right card. New names are written into the list by themselves.

The cards are the same, and so is the answer. If the same name stands on two cards, the older one still counts, as before.

Making the list takes a fifth of a second at most, only once. And if the list cannot be made, the keeper writes that down and goes through the box as before. Nobody loses a card.

To undo the change, revert it.

## The first list after a server start shows app conversations in their place

The list of conversations can show that one conversation belongs under another. For conversations made in the app, the server has to look that up first. It keeps the answer, so that every later list is quick.

After a server start there is no kept answer yet. The first list asked for it, but did not wait. It went out at once and said: place not known. A moment later the server knew it, but the list was already on the screen. The conversations stood loose, until the list was read again.

Now the first list waits for that one lookup. If several ask at the same time, they share it. The wait ends after one second at the latest. Then the list goes out as before, and the lookup goes on in the background, so that a later list has the answer. If something changes while the lookup runs, its result is thrown away, and the next list waits again, also for at most one second.

The wait is only for the owner, only when there are app conversations on the page, and only when nothing is known yet. When the server cannot read its list of projects completely, it does not wait at all and says honestly that the place is not known.

There was also a small test server for the phone app. It prepared the answer before the first question, so the fault could not show there. It no longer does that.

To undo the change, revert it.

# After a long conversation is condensed, lasting wishes come first and learned preferences are loaded again

**Change class:** correction — corrects: observed: on 25 December 2026, in copies of three long conversations, the short text after a compaction held only about half of the listed lasting decisions of the operator while finished single orders stood in it; on 25 December 2026, in long sessions, the preferences learned from the corrections of the operator were missing after a compaction although every session start loads them — surface: the text an agent receives after a compaction and the learned preferences in that text

These two small changes share no file and are tested together.

When a long conversation is condensed, the agent gets a short text with the words of its operator in it. Until now the newest messages went in first, so a yes to one small thing could take the place of a wish that should always hold. A small helper already reads each message once. It now also says whether the message still counts after it is answered, and lasting wishes come first.

When you correct an agent several times in the same way, it keeps a short note of what you prefer. That note was loaded when a conversation started, but not after a long conversation was condensed, so the agent could fall back into the old habit. Now the note is loaded again each time.

To undo both, revert the change.

## What the operator said to last comes before finished orders

When a long conversation with an agent is condensed, the agent gets a short text with your words in it. There is little room. Until now the newest messages went in first. So "yes, close that one" from this morning could take the place of "always tell me the reason" from last week.

A small helper already reads each of your messages once, to note what you decide. It now answers one more question in the same step: does this message still count after it has been answered? A lasting wish, a limit or a goal does. A question, a single order or a "yes" to one thing does not.

The short text then starts with what the conversation is about, your three newest messages, and your lasting wishes, also the old ones. Single orders and questions come last, if there is room. If you replace or take back a wish, it no longer goes first.

The short text also held long numbers and lists of what was missing. Those are gone, so more of your own words fit.

What this does not do: messages from before this change have no mark yet and keep their ordinary place. The helper can be wrong; then a message only stands earlier or later in the text, and nothing is deleted. To undo it, revert the change.

## Learned preferences are loaded again after a compaction

When you correct an agent several times in the same way, it keeps a short note of what you prefer. That note is put before the agent when a conversation starts. When a long conversation grows too large, it is condensed, and the agent starts again with a short text. The note was not in that text. So in a long conversation the agent could fall back into a habit you had already corrected.

Now the note is loaded again after every condensing. The short text has little room, so the note may take about 1,200 characters. To make room, the agent's own description and memory are shown shorter there; the full version stays in a file the agent is told to read.

If the server does not answer, the text comes without the note, as before, and nothing waits longer than a few seconds. To undo it, revert the change.

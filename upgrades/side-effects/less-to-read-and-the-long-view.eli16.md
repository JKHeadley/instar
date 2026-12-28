# After a shortening an agent reads only what it lacks and gets the phase and the long view

**Change class:** correction — corrects: observed: in December 2026 every recovery text ordered the agent to read two whole files again, also when nothing of the operator was missing from the short text, and most sessions followed neither order; in December 2026 the summaries of the current phase and of the whole conversation were written and kept, but almost never stood in the text an agent gets after a shortening — surface: the recovery text a Claude session gets after its conversation was shortened and the pages of lasting words beside that text

These two small changes are tested together.

When a long conversation is shortened, your agent was always told to read two whole files again. Now it is told so only when messages of yours are missing, and it is told which ones.

Your agent now also sees which phase the work is in and what the conversation as a whole has been about. Your own words still come first.

To undo both, revert the change.

## After a shortening an agent reads only what it lacks

When a conversation gets very long, it is shortened. The agent then goes on with a short text: what the conversation is for, what was decided, and the words of its owner. The longer version is kept in files.

Until now the short text always ended with an order to read two whole files at once. The order was the same whether something was missing or not. So most sessions skipped it, and then also skipped it on the days when it mattered.

Now the order says what it is for. When a message of the owner did not fit into the short text, the agent is told to read, and which messages those are. When nothing of the owner is missing, one line says where the rest can be found.

One file is still read each time: the one that says who the agent is and how it works. It is short, and it stands nowhere else. The larger block around it can wait until something in it is needed.

The short text also says at once whose word counts for approvals. Before, that stood only in the larger block.

To undo the change, revert it.

## The middle and the long view reach the agent after a shortening

A long conversation has a story: what is being done right now, which phase the work is in, and what it has all been about. The agent keeps a summary for each of these.

When the conversation gets too long, it is shortened, and the agent goes on with a short text. The words of the owner come first in it, and that stays so. But then there was almost never room for the summaries. They were written and kept, and the agent did not see them.

Now the summary of the phase, and the opening of the long one, have a place of their own. They stand at the end of the first page of the lasting words, a page the agent gets anyway. They take nothing from the words of the owner. If there are so many of those words that all pages are full, the summaries step back.

Each summary carries its date. One that does not exist is said to be missing in the short text; nothing is made up in its place.

One limit: a session on Codex does not get these pages. It sees the summaries only when the short text has room.

To undo the change, revert it.

# The Inbox counts older chats and headings explain themselves

**Change class:** correction — corrects: observed: on 27 December 2026 the Inbox view was read in the code and shown in a browser with invented projects: a project whose conversation was not among the loaded ones was missing from "Working" and "Waiting"; on 27 December 2026 the headings Work and Capacity stood on the Agent page without a word on what they hold — surface: the Inbox view of the Chats page and the Agent page of the dashboard

These two small changes share no file and are tested together.

The Inbox view now also counts older project conversations that are working or waiting. A row that says "Open to see messages" has not been loaded yet; tap it to read.

The Agent page now explains two of its sections in one sentence each: Work is about what is being done and what was promised, Capacity about the machines your agent runs on and what they cost.

To undo both, revert the change.

## The Inbox also counts older project conversations

The Chats page has a view called Inbox. It sorts your conversations: which projects are being worked on, which are waiting, and what else is recent. Each group shows a number.

But the page does not load all conversations at once. It begins with the newest ones and loads more when you scroll. The numbers counted only what was already there. A project that had been waiting for two weeks was further down, so it was missing from "Waiting".

That is the wrong way round. A project that has been waiting for a long time is the one you should see.

The page already had what it needed: the list of all projects, with the state of each. Now the Inbox uses it. Every working or waiting project with a conversation of its own is counted once, no matter how old that conversation is.

If the messages of such a conversation have not been loaded, the row says "Open to see messages". It shows no time and no number of new messages, because the page does not know them yet. Rows with a time come first, then the others by title.

A project without a conversation, or two projects that share one, are not counted here, because the Inbox is a list of conversations. The Work page shows them.

If the project list itself could not be read completely, the page shows no totals. A wrong number would be worse than none.

To undo the change, revert it.

## The Agent page says what Work and Capacity are about

Think of a kitchen with labelled drawers. On most of them the label is enough: knives, spoons, towels.

Two drawers carry one big word each. One says “Work”, the other says “Capacity”. Whoever has never opened them does not know whether the shopping list is in the first and the key of the cellar in the second. So they pull at one drawer after the other.

Inside each drawer lies a small card that explains it in one sentence. Until now you only saw it after opening the drawer.

This change puts the same sentence on the outside, under the word. “Work: what is being done, and what was promised?” “Capacity: what do I run on, and what does it cost?” Now you know which one to open.

Nothing in the drawers has moved, and the other labels stay as they were, because nobody had to guess with them.

To undo the change, revert it.

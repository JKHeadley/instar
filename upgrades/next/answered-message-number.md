# The number of the answered message is kept

## What Changed

When a person answers a particular Telegram message, its number is now written into the message log and the searchable history. The conversation search returns it as `replyToMessageId`, and the copy on another computer keeps it. Older messages stay without a number.

## What to Tell Your User

When you reply to one of my messages, I now write down which one you answered. So I can still tell later what a short "yes" belonged to.

## Summary of New Capabilities

- Conversation search: a Telegram result that was sent as a reply names the message it answers. It is a hint for reading, never a permission.

## Evidence

The unit file covers both log writers, the history over a restart, reading the log again, sorting in recovered messages, a second migration with an older program still writing, the copy for another computer and a search hit from one. The end-to-end file sends a reply through the real lifeline and the real server and finds the number in the log, the history and the search.

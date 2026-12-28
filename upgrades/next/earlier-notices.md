# Earlier Attention chats are easier to find

## What Changed

The dashboard labels the configured chat as current and puts verified earlier chats under it. A question link and an unread badge remain visible when the section is closed. Grouping appears only on a computer where the earlier chats have been verified and recorded locally. A computer without this record shows the ordinary list. The dashboard still names a computer that could not be reached.

## What to Tell Your User

Imagine two chats called Attention. One receives notices today. The other contains a question you still need to answer. In Conversations, look for “Current notices” beside the active chat. Open “Earlier notices” to read the older chat, or choose “View question” to go straight to the question. The unread badge remains visible when you close the section. Another chat that happens to share the title keeps its own place.

## Summary of New Capabilities

On a computer with a verified history record, the owner conversation list can identify the current Attention chat and link to its readable earlier chats.

## Evidence

The regression cases cover a changed destination, a damaged record, access restrictions, repeated list entries and the visibility of unread messages and questions. The browser review used invented chats at phone and desktop widths. It checked the link destinations and the closed, expanded and empty states.

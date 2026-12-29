# Project chats stand under their project and quiet chats under Agent work

**Change class:** correction — corrects: observed: a chat could appear outside its project while its parent was still loading, and reviewed helper chats filled the main list when the separate order of chats was not available; and the list on the web ignored that older Telegram chats were marked as quiet, and mixed them with conversations that need attention — surface: the projects and the group Agent work in the list of conversations on the web, and the main list of conversations on the web

These two small changes are tested together.

Open Projects to find conversations under their project, also while the list is still loading. Chats of helpers are grouped under Agent work, and unread messages there are counted on the group.

Older Telegram chats that are quiet now stand together under Agent work. You can still search for them, and a new unread message brings a chat back into view.

To undo both, revert the change.

## A chat stands under its project while the list loads

You open Projects to find a conversation about work already in progress. Its parent chat may be several pages down the list. When the agent has already named a visible project for that conversation, the page can show it there while the other chats load.

A known placement takes precedence. The page checks the project against the list you can see. It keeps a helper chat with its project even when a separate request for the conversation hierarchy fails.

For older helper conversations without a project, open Agent work to see the grouped chats. A pinned conversation, a conversation you have open or one with a question for you stays in view. Searching for a conversation still works. Opening a group changes what the page shows. Your conversation history stays where it was.

If you use more than one computer, the list can only include chats from the computers that answered. Check again after a missing computer reconnects before assuming a chat is gone.

To undo the change, revert it.

## Quiet Telegram chats go under Agent work

When you are looking for a conversation, old tests and handoffs can make the list harder to scan. The agent can now tell the web page which quiet Telegram conversations belong under Agent work. Open the group to read those conversations or use search to find one directly.

A chat with an unread message stays visible. So does a chat you pinned, a conversation you have open, a chat in a project or one with a question waiting for you. If two pages disagree about whether a conversation is quiet, it stays in view.

The quiet label changes how the list looks. It does not delete messages, mark a conversation as read or establish who wrote in it. Other conversations already grouped under Agent work can appear alongside the quiet chats.

If you use more than one computer, the list can only include chats from the computers that answered. Check again after a missing computer reconnects before assuming a chat is gone.

To undo the change, revert it.

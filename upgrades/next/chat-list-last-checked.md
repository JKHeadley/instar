# Keep chats visible when a computer answers late

## What Changed

Ask for the most recent list available to the same reader and show the time beside each saved chat. Use one early retry when the server asks for it.

## What to Tell Your User

If a computer is slow to answer, look for Last checked beside its chats. Unread then means the chat had unread messages at that time. Open the chat to see the latest messages available.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The type check and all code rules passed on December 29. The repeatList case cannot run on the old version because this change introduces the method. That failure provides no proof. The six other cases fail on their assertions and provide the evidence. The cases cover the time label, unread status, pinned chats, a slow reply, a fresh reply and clearing the page on sign-out.

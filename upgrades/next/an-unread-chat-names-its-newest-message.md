# An unread chat names its newest message

## What Changed

Unread Telegram rows of GET /mobile/conversations carry "newestUnread" with "atMs" and "id", when the newest message is known there and the reader did not write it.

## What to Tell Your User

Nothing changes on your screen yet. The list of chats now tells an app exactly which message is the newest one you have not read, so that an app can announce each message once.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: with a throwaway agent and an invented Telegram chat, two messages one after the other; the row names the second, and after reading it the field is gone. Four cases fail without the change: the newest message alone gives the same yes or no as the count, and now also its name, without loading rows; an idle Telegram chat names it from what the list loads; a row from another computer keeps it; and a remembered row stays unread while its newest message lies behind the last one read, also at the same time. One line in the end-to-end case asks for the field on the real route. All use invented messages.

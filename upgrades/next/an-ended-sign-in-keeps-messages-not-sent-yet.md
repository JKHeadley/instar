# A sign-in that ends keeps the messages that were not sent yet

## What Changed

When your sign-in on the dashboard ends, messages that were not sent yet stay saved in your browser. Before, they were deleted without a word. Text that you had only typed is still lost then, and the page now says so. A single refused read no longer signs you out.

## What to Tell Your User

Nothing to do. If the page asks for your PIN again, unlock it; waiting messages are still there and are sent as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Tried on 26 December 2026 with the real page code, an invented server and one invented message: of six cases the old page lost the message in three, the new one in none. No time was measured. New cases cover: an ended sign-in, with both answers the server gives, locks the page and deletes nothing; three kinds of refusal leave the sign-in, the page and the messages alone and are not asked again; a late answer to an earlier sign-in is ignored, also with the same key; when another tab already has a newer sign-in, only the old tab locks; saved messages are hidden when the server does not confirm the browser, stay visible when the connection is lost, and never appear for another browser key. One case runs in real Chrome against the real server: a message is written offline, the key changes, the page locks, it is unlocked again, and the message arrives exactly once. Fifteen cases fail without the change.

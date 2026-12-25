<!-- bump: patch -->
## What Changed

POST /attention on an agent without Telegram now keeps the item on the local attention list, which GET and PATCH already serve. Before, it answered 503 and the item was lost.

## What to Tell Your User

When one of my jobs wants to show you something, it now appears on your attention list even if you do not use Telegram.

## Summary of New Capabilities

None. An existing route now also works without Telegram.

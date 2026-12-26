<!-- bump: patch -->
## What Changed

A promise becomes a Work Board card only when it names the message it answers, or when it sends something outside. In a conversation where a person wrote in the last seven days, `POST /commitments` refuses a promise without `sourceMessageId` once with `request-message-needed` and names the newest message; `"ownWork": true` records it without a card.

## What to Tell Your User

New cards on the Work Board now come from what you asked for. My own chores are still tracked, but they no longer make cards.

## Summary of New Capabilities

When I record a promise I name your message, or say that it is my own work.

<!-- bump: patch -->

# Approve everyday work under the Telegram message

## What Changed

When the agent's Telegram reply links one work card that waits for a go-ahead, and the card says it asks for everyday work, the message carries two buttons, Approve and Hold, and a line that names the card. The tap counts only from the owner's own Telegram account, in the topic the message was sent to, and only while the card is as it was when the message was sent. A card can now say what it asks to allow (`act`). Sensitive acts, and cards that do not say, stay in the app.

## What to Tell Your User

Everyday work can be approved or put on hold right under the message in Telegram, without opening the app. Anything sensitive, such as lasting access, spending over your budget or deleting something for good, still asks you in the app.

## Summary of New Capabilities

- Approve and Hold buttons under a Telegram message that links one everyday work card.
- A work card can name what it asks the owner to allow, in the field `act`.

## Evidence

Tests drive the real Work Board, the real reply route and the real route for forwarded taps with a recorded Telegram interface. No tap by a person on a live phone has been made yet.

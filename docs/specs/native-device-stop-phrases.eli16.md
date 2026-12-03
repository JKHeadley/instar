# ELI16 — the phone learns which words are "stop"

## What this is

When you type exactly "stop" (or one of a few other words like "abort" or "/stop") into a conversation, the agent stops the session it reaches. That is the emergency brake.

Phones now keep a message you sent until the agent confirms it, so nothing is lost when the connection drops. But a saved "stop" is risky. If it goes an hour later, by itself, it may stop a session that is doing something you now want, or a different session from the one you meant. The pending-sends design for the dashboard (web-chat-durable-outbox) already says: a saved stop is never sent by itself. It goes once, at the moment you press Send, or it waits for you to send it again by hand.

To do that, a client has to know which words count as a stop. It must not guess, because a guess like "any message containing stop" would hold ordinary messages like "please stop the build after tests". The only right list is the server's own: the exact set it uses when it decides a message is a stop.

## What already exists

The dashboard's status answer already carries that list (`stopPhrases`). The Android app cannot read that answer, because it is only for the dashboard's sign-in. The phone's own status answer (`GET /mobile/device`, signed by the phone's key) did not include the list.

## What is new

The phone's status answer now includes `stopPhrases` for an approved phone. It is the same function the server's stop check uses, so the two can never disagree. A phone still waiting for approval, or one that was removed, does not get it.

The Android app (a separate change in the app's own repository) reads it when a conversation opens and again before it sends anything it saved earlier. A saved message that is exactly a stop word, or that it cannot check because the agent has no list, is held with its text intact, and the person puts it back in the composer and sends it again if they still mean it.

## Safeguards

- The list is read-only and comes from the existing canonical set; nothing about how the server treats stops changes.
- No new route and no new permission: it is one more field on an answer the phone already reads.
- Removing the field (a revert) only means the phone treats saved messages as possibly stops and holds them for a tap, which is the safe direction.

## What you need to decide

Nothing. This is a small, reversible addition that the agent approves itself.

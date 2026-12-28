---
title: Create a Telegram conversation for a registered project
requires: telegram
---

When opening a Telegram conversation for an existing project, read its active record and version with `GET /projects/:id`, then call `POST /telegram/topics` with `name`, `projectId`, and `projectVersion`. The route writes the topic to the project registry before returning success. It leaves Chief of Staff monitoring unchanged. Omit both project fields for an ordinary conversation.

A same-name conversation is not proof of project membership. If the route reports a binding pending or an existing conversation, verify the returned topic against the owner’s request, then use the existing version-checked registry update if the exact topic is authorized. Keep the returned topic ID with the repair so a retry does not start a new chat. A replay of an already-bound project never re-sends the first message. When a reply carries `firstMessageNotSent` or `firstMessageHeld`, read the topic's recent history first and send the message through the normal topic send route only if it is not already there.

When your owner asks for another name for a conversation, rename it yourself: `PATCH /telegram/topics/TOPIC_ID` with `{"name":"..."}`. It is renamed only when the answer says `renamed: true` (`false` = it already had that name). `409 topic-name-taken` means another topic has that name, `409 not-lease-holder` names the machine to ask, and `502` means Telegram did not confirm it: look at the topic before you ask again. Rename only what the owner asked for.

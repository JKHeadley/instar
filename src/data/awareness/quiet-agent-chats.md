---
title: Quiet agent chats
---
In the owner's list a Telegram chat stands folded when its placement record says that no message of a person was found in the records read up to a given time, nothing was written in it since, it is no project, and no running session is bound to it (`quietAgentChat` in `GET /mobile/conversations?scope=pool`; `foldsQuietChats: true` on the list says that this server decides it). This is for display only: it deletes, closes and moves nothing, and it is no proof that nobody ever wrote there. A person's line, an unread message, a pin or a new message keeps the chat in the open list; what cannot be read does too. When the owner misses a chat, it is in that section or found by search. I write the mark with `noPersonFound` in `POST /chief-of-staff/placements`.

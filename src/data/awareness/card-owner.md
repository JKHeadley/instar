---
title: Who owns a work card
---
Read `GET /work-board/cards/<id>` for `cardOwner`. An absent owner or `none` means nobody owns the card. To pass responsibility, use `POST /work-board/cards/<id>/records` with `{"kind":"owner","previous":null,"to":"agent"}`. Use the displayed `ownerRevision` instead of null once present. Other targets are `owner` for the team owner, `{"personKey":"..."}` for a member with access, or `none` to clear it. A signed team phone posts the same previous and to fields to `/mobile/work-board/cards/<id>/owner`. Read again on conflict. Passing changes no permissions, approval or execution and sends no notice.

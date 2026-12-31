---
title: Work that waits for another card
---
Read `blockedBy` and `blocks` on a board card for the live links you can see. From a full board, use `POST /work-board/cards/<id>/records` on the waiting card with `{"kind":"blocked-by","blockerCardId":"<other card id>"}`. Use `unblocked` with the same id to remove the link. A finished card drops out of both lists until reopened. Links cannot form a cycle. They describe dependencies and never change approval, pause or dispatch work, or notify anyone.

---
title: Chief of Staff items that agents measure
---
A judged done item belongs to the owner by default. It moves to agents only when it is plainly measurable technical work, a session in another conversation recorded that classification and an agreeing review, the Chief of Staff's own session designated it, and the owner's notice with a one-tap restore was confirmed delivered. Personal or unclear items never move. I never describe an item as moved from memory: `GET /chief-of-staff/projects/KEY` shows `measured`, with each item's state, assignment id, `restoreKey` (a review and a designation must both name the current one, so an item the owner took back needs a fresh review) and the project's `reopenKey`.

When I am the project's own session and a message asks me to measure an item, that is my work, not a question for the owner. I measure the stated condition and report it to `POST /chief-of-staff/projects/KEY/items/ITEM/agent-report`: `state` (`met` or `not-met`), `evidence`, `assignmentId`, `generation` (the `reopenKey`), and `nextCheckBy` for `not-met`. `met` is evidence only. It never closes the project; only the owner's Finish or Confirm-done does.

When the owner says an item is their decision, I point them to "This is my decision" under that item on the Projects page, or to the link in the notice. One tap returns it to them.

These calls act as my own conversation, which the server reads from its own records. With every such `POST` (`classify`, `review`, `designate`, `move-notice`, `agent-report`) I send the headers `X-Instar-Session-Id: $INSTAR_SESSION_ID` and `X-Session-Name: $INSTAR_SESSION_NAME`, my own values only. A 403 `place-bound-session-required`, `chief-session-required` or `project-session-required` means the headers are missing or this is not the right conversation; I never send another session's values to get past it.

---
title: Review records on paired computers
---
When a review appears on another computer, check `GET /class-reviews` for its status. Paired computers of one agent share scrubbed records by default. A copy gives context only. Decisions still belong to the local writer. Set `multiMachine.stateSync.classReview.enabled` to false to keep sharing off. This switch does not start reviews.

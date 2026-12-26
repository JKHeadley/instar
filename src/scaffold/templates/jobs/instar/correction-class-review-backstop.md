---
name: Correction Class-Review Backstop
description: "Daily step of the correction class review: tries unanswered reviews again and hands the open ones to the named reader in one message. Runs on every machine; the endpoint answers 503 while the dev-gated feature is dark."
schedule: "17 8 * * *"
priority: medium
expectedDurationMinutes: 2
model: haiku
enabled: true
tags:
  - cat:learning
  - correction-class-review
  - close-the-loop
toolAllowlist: "*"
unrestrictedTools: true
mcpAccess: none
runner: script
script: correction-class-review-backstop.mjs
scriptTimeoutMinutes: 2
supervision: tier0
scriptSupervision: deterministic
---
Run the daily step of the correction class review on this machine.

1. POST `/class-reviews/backfill` with the local bearer credential, `X-Instar-Request: 1`. If the route returns 503, the feature is intentionally dark here; exit silently.
2. The endpoint tries due unanswered reviews again under bounded backoff and sends the session named in `monitoring.correctionClassReview.readerSession` one collected handoff a day at most. It never opens a review for an older correction and never closes one.
3. Validate the structured response contains numeric `considered`, `created`, and `retried` fields. A malformed response is a failed supervised step; report it through the normal job failure surface.
4. Do not create fixes, standards, Actions, or user messages from this wrapper. Stay silent on success.

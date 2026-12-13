<!-- bump: patch -->
## What Changed
Two background checks stop paying for the same model call twice.
- The stop check, while it is only watching (shadow mode), reuses its last verdict when the same session stops again with exactly the same input. No new model call is made. When the check is enforcing, nothing changes: every stop is judged fresh.
- When a failed message to you is retried with exactly the same text, the retry service skips its own local tone check if that same text already passed it cleanly. The reply route still reviews the message as before.

## Why
On one subscription login, the two watch-only checks made most of the background model calls in a busy half hour, and many of them judged an input already judged moments before. Those repeat calls burn subscription quota without making any check stricter.

## What Stays the Same
Enforcing stop checks, every reply-route review, credential checks on every send, and all rejections are unchanged. A changed message, another session or another delivery always gets a fresh review. A failed or fail-open review is never reused.

## What to Tell Your User
Nothing needs telling. Your agent uses a little less subscription quota on background checks.

## Summary of New Capabilities
Watch-only stop checks reuse a recent identical verdict, and delivery retries of identical, already-passed text skip one repeat tone check.

## Evidence
Unit tests tests/unit/stop-gate-shadow-replay.test.ts (an identical input in shadow mode makes one call; a changed message, another session, enforce mode and a shadow-to-enforce switch each make a fresh call; a fail-open is not reused; the time limit and size cap hold) and tests/unit/delivery-sentinel-tone-review-once.test.ts (three retries of identical text pay one sentinel check and three route posts; changed text or another delivery gets a fresh check; a gate error or fail-open is not reused; a rejection stays final).

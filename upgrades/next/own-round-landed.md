<!-- bump: patch -->
## What Changed

A hand-off to the merge watcher that meets an attempt begun during its own reads now waits for that attempt and reads again, instead of answering `skipped:busy-in-act`. If the watcher itself landed the same pull request and head during the hand-off, the answer is `merged`.

## What to Tell Your User

Nothing changes in how I work for you. Some of my changes are tested once instead of twice.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Log of the watcher since 20 November 2026: 17 hand-offs met an attempt in progress (12 answered busy, 5 waited); in 15 of them the same change landed within a minute. On 25 December the watcher landed #5193 at 07:46:43; the line had already started #5194 at 07:46:31 on the main before it.

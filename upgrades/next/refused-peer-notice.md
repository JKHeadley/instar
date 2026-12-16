<!-- bump: patch -->
## What Changed
When your agent serves several people and memory privacy refuses a message from another agent, someone is now told. The session that last wrote to that agent gets a short notice, or your Attention topic does. The notice names the sender, the time and the subject, never the message text. If no one can be told, the agent records that as a problem instead of staying quiet. A routine ping from another agent raises no notice, and notices are limited to 3 an hour per sender and 20 an hour in all.

## Why
A refused message used to sit unread with no notice, so a reply someone was waiting for could go unseen.

## What Stays the Same
The refusal itself does not change, and no other agent gets any new access. The message text stays where it was and is not shown in the notice.

## What to Tell Your User
If another agent sends something that privacy settings block, you or the working session will now see a short note that it arrived and was blocked, without its contents.

## Summary of New Capabilities
A refused peer message raises one notice to the last session that wrote to that peer, or to the Attention topic.

## Evidence
Unit tests tests/unit/refused-peer-notice.test.ts and tests/unit/ThreadlineRouter-peer-place.test.ts: the notice route and fallbacks, no body text or message id on any route, a session elsewhere with the same name never notified, a hub post counted only when accepted, the subject placeholder and sanitising, one notice per message, the per-sender and overall notice limits, no notice for a probe, and the refusal unchanged at all three refusal points.

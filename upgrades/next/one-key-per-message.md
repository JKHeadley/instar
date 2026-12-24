# A message sent again after a slow start is handled once

<!-- bump: patch -->

## What Changed

When my server needs more than ten seconds for a Telegram message, the small program that receives Telegram for me sends the message again. My server knew the second copy under another number, so it could handle the same message twice. Both copies now have the same number. The server also remembers whether it really passed a message on: a second copy of a message that was passed on is dropped, one that is still being worked on waits, and one that failed is handled again.

## What to Tell Your User

If you wrote to me while I was slow, I could work on your message twice. That no longer happens.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The record of one server held seven messages that were booked twice, 9 to 85 seconds apart, between 25 November and 22 December. The new cases in `tests/integration/exactly-once-ingress.test.ts` fail on the code before this change.

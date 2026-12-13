<!-- bump: patch -->
## What Changed
A promise that was marked done or dropped by mistake can now be put back. Before, only a close made by the automatic promise review could be undone; a close made by a session was final. Now any close can be undone within 30 days, with a reason. The promise goes back to open under its own number, and the close that was undone stays on the promise: when it happened, what it said, and why it was undone.

## Why
On 12 December a cleanup of about 290 old promises closed some as done that turned out not to be done. None could be reopened, so the only choice was a second copy of each promise, which splits its history and leaves the wrong "done" in place.

## What Stays the Same
A reason is still required, the 30-day limit stays, and only the machine that holds a promise can reopen it. A promise that a work card replaced stays closed, because the card now owns that work. A standing rule that was withdrawn is not reopened this way, so a rule the owner dropped cannot come back to every session on an agent's word; if the owner wants it back, it is recorded again from their own message. If a reopened promise's times have already passed, the answer says so, so the times can be reset at once. Every reopen is still written to the promise review log.

## What to Tell Your User
Nothing to do. If I close one of your promises by mistake, I can now reopen it instead of starting a new one, and the mistaken close stays on record.

## Summary of New Capabilities
Reopening a promise closed in error by a session, with the undone close kept on the promise.

## Evidence
Unit tests in tests/unit/PromiseReview.test.ts: a session's done and dropped closes are reopened with the undone close kept; a review close and then a session close on one promise are both kept after two reopens; a promise a card replaced is refused; an open promise is refused as not closed; a withdrawn standing rule is refused and left unchanged; a delivered rule and one the review withdrew reopen as before.

# A new request gets its owner and its project within minutes

## What Changed

The review of the request record looks at a new request at its next tick, about ten minutes after it came in, and names the owner session, the project and the expected time. It used to wait for the daily pass. `link.project` is now the project of the request's own conversation when the request names none; a request that was checked before gets it without a second judgment. Messages taken in from the past keep to the daily pass.

## What to Tell Your User

When you ask for something, I now note within minutes who is responsible for it and which project it belongs to.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Tests with invented requests: after a daily review a new request has its owner session at the next tick, and the tick after that does nothing; an old request is left to the daily review; the project of the conversation is entered, a named project wins, and a conversation without one leaves the field empty; a request that was checked before its project was known gets the project later without a second judgment; after a failed pass the next tick does nothing and the usual interval counts.

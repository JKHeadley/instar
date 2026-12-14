<!-- bump: patch -->
## What Changed

A new read-only route, `GET /local-verify/losses`, counts four test-line losses for a Pacific day straight from the Local Verify log:
- the wait from a result on the faster machine to its next admission;
- main-line checks owed by the timer or by an audits change;
- passes that did not merge within 10 minutes;
- passes repeated because main moved.

## What to Tell Your User

Losses on the test line can now be read the moment they happen, instead of being counted at the next review.

## Summary of New Capabilities

One route returns the four counters for any day the log still covers. It says plainly when the log no longer reaches the start of that day.

## Evidence

Unit and route tests cover each counter on both sides of its boundary. On the Studio's log for 13 Dec the route's numbers equal the Ladder Compass's page: last hand-off gap 5.4 minutes, six main checks, one pass not merged, no pass repeated because main moved.

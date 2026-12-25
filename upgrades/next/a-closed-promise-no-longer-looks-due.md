# A closed promise no longer looks due

## What Changed

Promises that are finished no longer say "due in ..." or "waiting on ..." in the list "Closed this week". They say Done, Dropped or Expired. Their details no longer announce a next update or a next step.

## What to Tell Your User

On the Promises page, finished work now reads as finished. Open promises look the same as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Counted on 25 December 2026 with the page code before and after the change on the same list: both texts were there before, and none was left after. The real page, run in Chrome with the old and the new code against a running server, read only, showed the same with all closed promises unfolded. Five new cases: a delivered, a withdrawn and an expired promise that still carry dates and a wait show only how they ended; the details of a closed promise claim no wait, update or next step and keep the request, the promise, the due date and the result; an open promise keeps its wait and its date. The first four fail without the change; the last passes before and after.

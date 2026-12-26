# A Schedule filter goes when its button goes

## What Changed

On the page "Schedule", the filter "Your jobs" or "Instar defaults" is cleared when no such job is in the list any more. Before, it stayed on without a button and hid the other jobs.

## What to Tell Your User

The page "Schedule" no longer hides jobs behind a filter that has no button.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In Chrome on 25 December 2026, on the shipped page with made-up jobs and its own refresh, the list said "No job matches." after one refresh and still after the second, at 390 and at 1280 pixels, and the button "Your jobs", which clears the choice, was gone. The other button was still there and would have shown its two jobs. Nine cases in a new file read the shipped page again and again, as its refresh does: the last of "Your jobs" goes; the last default goes; the job is there but failing and stands in another section; a later job does not bring the choice back; search and order stay; the only such job was on another machine that can not be read. These six are planned to fail without the change. Three are controls: a choice with a button stays, an unreadable list keeps the choice, and a search without a match stays and says so.

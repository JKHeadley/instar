# A Plans filter goes when its button goes

## What Changed

On the page "Plans", a filter such as "Paused" or "Archived" is cleared when no plan is in that state any more. Before, it stayed on without a button and hid the other plans.

## What to Tell Your User

The page "Plans" no longer hides plans behind a filter that has no button.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In Chrome on 25 December 2026, on the shipped page with made-up plans and its own refresh, the resumed plan was missing from the list after one refresh and still after the second, at 390 and at 1280 pixels, and no button was left. With the change it is listed after the first refresh. A choice whose button is there stays in both, also after a failed read in between. Eleven cases in a new file read the shipped page again and again, as its refresh does: the paused plan resumes; the archived plan leaves the list; the idle and older plans come back; one choice goes while the other stays; a later pause does not bring the choice back; other reads fail while the state is gone; the only paused plan now waits for the person. These seven are planned to fail without the change. Four are controls: a choice with its button, a plan list that fails, one without records, and failed reads beside the plan list.

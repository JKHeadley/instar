# The Context Budget page no longer waits for its storage totals, and it says what got lost

## What Changed

Measure the storage totals in the background and answer with the last ones. Count missing notes apart from missing records and use those counts on the page. Let the watcher leave one record for each round.

## What to Tell Your User

The Context Budget page now says how often a shortened conversation came back without all its notes, and when it last happened. You don't need to do anything.

## Summary of New Capabilities

GET /context-budget/layers answers with the storage totals of the last background measurement and its time. Each recovery group in GET /context-budget/sentinel carries incomplete, unrecorded and lastIncomplete.

## Evidence

Without the change, fourteen planned comparisons fail. The answer reads file sizes, overlapping questions repeat the walk, quiet rounds leave no record, a missing record counts like missing notes, and the page warns without a share or a time. The cases use invented folders, conversations and counts. One case lets a question run before, during and after a measurement and checks that no size is read for it. Others cover a failed measurement, a stop during the first wait, a skipped overlapping round, losses three and four days old, and an older server without the new counts.

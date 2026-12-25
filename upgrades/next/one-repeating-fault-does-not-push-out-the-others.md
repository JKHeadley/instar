# One repeating fault no longer pushes all other faults out of the list

## What Changed

Your agent notes what does not work as it should. If one thing failed again and again, it filled the whole list and the other notes were lost. Now they stay.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The file of a running server was counted: most entries belonged to one feature with three reasons in turn. Tests with a real file: after 150 repeats an older, different fault is still there; the same with reasons that carry changing numbers; if every feature came once, the oldest entry leaves as before; a longer file is cut back to 100 and holds the newest entry; an entry that is resolved later changes in its place.

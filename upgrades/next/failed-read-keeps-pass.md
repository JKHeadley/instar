<!-- bump: patch -->

## What Changed

When a change had passed its full test run and GitHub could not be read at the moment of merging, the finished run was treated as out of date and given up. It is now kept and offered again for up to ten minutes, as already happened when main itself could not be read. The log names such a case as unreadable.

## What to Tell Your User

A short internet dropout at the wrong moment no longer costs a finished test run. I keep the result and try again.

## Summary of New Capabilities

None. An existing retry covers more kinds of failed reads.

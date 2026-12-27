# Three unused steps of the hand-started document check are removed

## What Changed

Three unused steps are removed from a script that developers start by hand to check decisions in documents.

## What to Tell Your User

Nothing to do. Documents, comments and decisions work as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The two functions for marking and commenting used each other and nothing else used them; the third had no use at all. The existing tests of decisions in documents stay green, and the script was type-checked by itself, because the type check of the project does not cover scripts: 41 errors before the change and 28 after it. The first errors shown say that the browser package is not installed on the checking machine; the messages were not compared one by one. Read by hand: no name that was removed is still used. There is no failing run before the change, because it is a removal.

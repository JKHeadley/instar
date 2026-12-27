# A test that passes on its second try once no longer opens a notice of its own

## What Changed

A test file that passes on its second try once is counted, but it no longer opens a notice of its own.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Nothing was measured for this record. The reason is the pile of open notices that nobody worked on one by one. Two cases were changed, because they expected the first notice. One now shows that a pass on the second try is counted for main and for a pull request and raises no notice, and that main stays healthy. The other shows that six such passes within a day raise exactly one notice, with the count three. Both fail on the state before.

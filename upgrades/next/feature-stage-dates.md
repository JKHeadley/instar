# Compare the first plan for a feature with its completion date

## What Changed

The feature board compares each stage with its first recorded target. Open a feature to see the dates. A reopened stage has its own history.

## What to Tell Your User

You can now see whether a feature finished early, on time or late. Tap the feature for the dates. If the first date is missing, the details say “First plan unknown” and the row leaves the comparison blank.

## Summary of New Capabilities

The feature board can show the first target and verified completion day for each stage. It can also show when a review confirmed a result whose exact completion date is unknown.

## Evidence

A test moves an October 5 target to October 12. The work finished October 7 and the review confirmed it October 9. The board keeps those three distinct dates. Against the earlier code, nine tests failed on their assertions. One more stopped before its assertion because the stageDates field did not exist yet. Only the nine assertion failures provide direct evidence. The tests cover missing dates, a change of year, reopened stages and the same review read from another computer.

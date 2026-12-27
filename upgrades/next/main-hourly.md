<!-- bump: patch -->
## What Changed

The long tests of main at the code host run once an hour when something has landed, in their own workflow, and at once after a red run when main has moved on. A run with nothing to test ends as cancelled. The short checks stay with every landing.

## What to Tell Your User

Nothing. This is about our own test runs.

## Summary of New Capabilities

None.

## Evidence

26 December 2026, counted from all runs of ci.yml on main: 120 runs, 98 cancelled, 21 green, 11,359 machine minutes. The new test starts the program with a stand-in for the code host and shows that a run with nothing to do does not end as a success. The damaged version, in which the server still asks the old file, turns its own case red.

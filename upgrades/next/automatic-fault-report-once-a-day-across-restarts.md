# The same automatic fault report is filed once a day, also across a restart

## What Changed

The same automatic fault report is no longer filed again at every restart.

## What to Tell Your User

Nothing to do. The list of bug reports stays readable: a fault that the agent reports by itself appears once a day, not again after every restart.

## Summary of New Capabilities

None. This is a correction.

## Evidence

12 automatic reports for three faults between 18:00 and 18:56 on 24 December 2026, three at each of four server starts. The new test fails on the old code and passes with this change.

<!-- bump: patch -->
## What Changed

A test lane that reaches its time limit is stopped only if no test file has started or finished in the last ten minutes. Otherwise it gets ten minutes more, up to the limit of the whole run.

## What to Tell Your User

Nothing. This is about our own test runs.

## Summary of New Capabilities

None.

## Evidence

Counted on 27 December 2026 from the runs of main on the Studio since 20 December: 61 checks, 6 ended at the limit of 60 minutes. The slowest test file takes 71 seconds. A damaged version that never gives more time turns the new case red.

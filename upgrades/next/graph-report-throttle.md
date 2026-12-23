<!-- bump: patch -->
## What Changed

When shared conversations wait for another machine, the server repeated the same warning every few seconds. The list of recent faults keeps 100 entries, so that one warning pushed the others out within minutes. Each warning of this feature is now written once per cause in 15 minutes. A new cause is still written at once.

## What to Tell Your User

If I run on more than one machine, one repeated warning no longer hides the other problems in my own fault list. There is nothing to set.

## Summary of New Capabilities

None. An existing limit now covers all warnings of this feature.

<!-- bump: patch -->
## What Changed

When the merge line hands over a change, scripts/safe-merge.mjs asks its independent questions at the same time and each only once. The last check right before the merge always asks anew. A change without dependents skips the check that precedes moving them.

## What to Tell Your User

Nothing. This is about our own merge line.

## Summary of New Capabilities

None.

## Evidence

The wait was measured on the merge line on 27 December 2026. The gain of about 5 seconds a landing is calculated from the single questions, not measured. A test with a stand-in code host that answers every question after a fixed delay counts what is asked, when, and in which round.

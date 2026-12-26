<!-- bump: patch -->
## What Changed

The agent can withdraw its own inward Work Board card that reads `needs-approval` when nothing ever happened on it: no act of a person, no hand-over, no evidence, no claim. Until now only cards that read `not-started` were accepted, and these answered `409 not-withdrawable`.

## What to Tell Your User

Your agent can now clear old cards of its own that were never started, also the ones that were waiting for an approval nobody was asked for. Cards you opened or touched are never cleared.

## Summary of New Capabilities

Old agent cards that wait for an approval and never started can be taken off the Work Board and put back.

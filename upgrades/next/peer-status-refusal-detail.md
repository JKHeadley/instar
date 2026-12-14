<!-- bump: patch -->
<!-- internal-only -->
## What Changed

The verification lead can tell when another test machine refused a status request. If an older machine reports a different verifier build without a detailed breakdown, the lead shows both build fingerprints.

## What to Tell Your User

The alert now helps distinguish an access problem from a lost connection. A build difference alone does not tell you which release to install.

## Summary of New Capabilities

The existing status report and alarm explain these two cases more precisely.

## Evidence

The test cases cover both refusals, missing component details and the first scheduled alert.

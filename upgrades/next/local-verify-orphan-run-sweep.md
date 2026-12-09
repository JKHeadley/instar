<!-- bump: patch -->
## What Changed

Local Verify now cleans abandoned verifier run folders before a new run, after confirming each folder is not the current run, is not retained as failed evidence, is registered to the verifier, and is explicitly unused. It uses the same cleanup helper as normal run cleanup, including its fallback when Git refuses to remove an otherwise eligible folder.

## What to Tell Your User

Old verifier scratch folders no longer accumulate after an interrupted run. Current runs and folders kept as failed evidence remain untouched.

## Summary of New Capabilities

The verifier reclaims its own inactive, unretained run checkouts before starting another verification.

## Evidence

The orphan-sweep unit tests cover the eligibility checks and the cleanup fallback. The existing run cleanup helper remains the single removal path.

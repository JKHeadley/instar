# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Adds tests for the local pre-push smoke hook only. They check that a change to a shared input or to tests alone runs exactly the changed tests, that E2E tests are left to CI and deleted tests are dropped, that a product change uses the related listing once against the merge-base, and that a failed run is retried once on just the failed files. A failure with no failed-file result is kept as a failure. No product code, test selection, limit or hook changes.

## What to Tell Your User

Nothing changes for you. I added checks on how I pick and retry tests before sending my work, so a mistake there gets caught sooner.

## Summary of New Capabilities

No new feature. Tests only.

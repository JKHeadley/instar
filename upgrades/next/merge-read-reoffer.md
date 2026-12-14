<!-- bump: patch -->

## What Changed

When a finished, passing change cannot be merged only because a read of GitHub failed, the merge step now reads again (twice, quickly) and the service offers the change again up to three times, each after it has shown it can read GitHub again. Failures after a merge was sent are never retried.

## What to Tell Your User

Nothing changes for you. Finished changes land on their own after a short network hiccup instead of waiting for someone to push them along.

## Summary of New Capabilities

None.

## Evidence

scripts/safe-merge.mjs (the opening PR read), src/monitoring/MergeRunner.ts (parseResultDetail), src/localVerify/handoffReadRetry.ts (budgetPerHead, the reasons), src/localVerify/LocalVerifyService.ts (the shared budget), tests/unit/localVerify/handoffReadRetry.test.ts and tests/integration/safe-merge-opening-read-retry.test.ts.

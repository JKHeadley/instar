# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The local verifier can check whether two machines together covered the same tests and reached the same decision as an ordinary run. The comparison starts off and requires a separate booking and trusted runners.

## What to Tell Your User

The normal test run still decides whether a change can merge. You can check whether the comparison feature is enabled without starting any tests.

## Summary of New Capabilities

The authenticated GET /local-verify/split-practice endpoint reports the mode and review threshold. A practice result cannot approve a change. The comparison keeps original failures and checks that both machines share one retry budget.

## Evidence

The test fixtures cover changed test identities, missing files, duplicate reports, interrupted work and repeated retry requests. The status route has integration and lifecycle coverage.

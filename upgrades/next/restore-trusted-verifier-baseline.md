# Restore the verifier’s trusted baseline

<!-- bump: patch -->

## What Changed

The pull request verifier now measures the exact main-branch baseline in a separate guarded checkout before it runs pull request code. This restores the required measurement for fixes that passed their tests and were still waiting to merge.

## What to Tell Your User

Pull requests can complete their existing merge checks after the repaired verifier is installed and verifies them again. The test, review, and signing requirements still apply.

## Summary of New Capabilities

The existing merge check can measure the trusted baseline again.

## Evidence

The focused tests cover setup order, guarded Git cleanup after a partial add, and refusal when baseline measurement fails.

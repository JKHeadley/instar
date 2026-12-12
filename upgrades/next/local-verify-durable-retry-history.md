# What Changed

Local Verify now saves the recent set of test files that needed a retry, together with the clean main run that established that history. After a restart, it restores that history only when the saved full-run receipt and machine lease still match. If the state is missing, incomplete, or interrupted, retry-based shortcuts stay disabled until a clean full main run records the history again.

## What to Tell Your User

The verifier can keep using a valid retry history after a restart, so installs no longer automatically make it forget which test files already needed retries. If it cannot confirm that history belongs to the same machine and main run, it performs a full main check before using retry-based shortcuts again.

## Summary of New Capabilities

The Local Verify service durably restores its rolling retry-file set and clean-main marker under the same head, verifier, policy, Node runtime, machine, and lease checks as its full-main receipt. Pending attempt markers prevent an older asynchronous completion from erasing a newer run's state.

## Evidence

Focused tests cover valid same-holder restart restoration, missing legacy retry state, pending-marker recovery after a failed write, and attempt-token isolation when overlapping completions write state.

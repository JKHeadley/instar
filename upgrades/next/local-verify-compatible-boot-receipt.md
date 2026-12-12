# What Changed

After a restart, Local Verify can reuse a saved full main result only when the saved clean run exactly matches its full-evidence receipt and the existing head, machine, verifier, policy, Node, age, health, and lease checks still pass. Any missing, unreadable, malformed, retry-bearing, or mismatched history still requires a fresh local full run.

## What to Tell Your User

When the verifier restarts, it can keep using a recent clean main check if the saved record still proves that exact result belongs to the current main and verifier. This avoids repeating a long check after an install while keeping checks that involved a retry or changed conditions on the normal full-run path.

## Summary of New Capabilities

Local Verify safely reuses a compatible clean full-main receipt after restart while retaining the existing retry-history safeguards.

## Evidence

The focused LocalVerifyService screen passed, including the exact-head clean-receipt path, retry-bearing receipt refusal, mismatched-history-time refusal, and existing receipt compatibility checks. Type checking and lint also passed.

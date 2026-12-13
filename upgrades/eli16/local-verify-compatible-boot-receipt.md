# Keeping a Recent Main Check After Restart

## What is this?

Local Verify sometimes restarts when the service is updated. Before this change, it could forget that it had already completed a full check of the current main branch and run that same check again. Full checks take time and occupy a machine that could test a waiting change.

This change lets the service reuse a saved result after restart when it can prove that the result is still the right one. The saved clean run must refer to the exact current main commit and must match the service's full-evidence receipt, including the same completion time. The existing checks still confirm that the machine, verifier, policy, Node version, health, lease, and result age are acceptable.

## What happens when the record is uncertain?

The service runs the full check again if the saved history is missing, unreadable, malformed, has a different completion time, or shows a retry. A clean result from an older commit cannot authorize a newer result for the same commit. This makes the restart behavior fail safely when records disagree.

The set of test files that have needed retries is still kept only in memory. After restart, that history is unknown. Reusing a clean main receipt does not make a retry-bearing change eligible for credit or let a retrying main run establish a baseline. Those rules remain blocked until a clean full local main run completes in the current process.

## Why does it matter?

A recent clean main check can remain useful across a service restart, so an install does not automatically force another long check. When the saved proof is not exact and complete, the service pays for a fresh check rather than guessing.

## How can it be undone?

Reverting the change restores the previous behavior, which schedules a fresh full local main check when the service starts or changes lease.

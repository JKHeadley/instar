# Why a full green can establish the main baseline after main moves

## What went wrong

Local Verify can spend a long time checking one version of main. While it runs, a pull request can merge and create a newer main version. The check still proves that the version it started on passed. If that was the first full local check after a restart, the service previously failed to record it as the fresh independent baseline because main had moved before the result arrived. A child pull request that had already passed on the old version was then checked again in full, even when the signed run record proved the exact new tree.

## What changes

A complete green full check run locally can now establish a fresh baseline for its newer main child, even if main moved while it was running, but only after that child passes the existing signed proof. The service checks whether the newer version is the squash of a signed, successful pull request run based on that exact parent, and whether the signed run's tested tree is exactly the tree now on main. Until those checks pass, the older parent does not refresh the current-main baseline.

## What remains protected

The child is credited only when the existing proof is complete and still matches: the landing must be associated with the right pull request and parent, the tested tree must equal the landed tree, all required test lanes must have passed, and the verifier, policy and runtime must match. The service also checks the current main reference again before applying credit. A missing proof, changed reference, incomplete test result or mismatch keeps the full main check in the queue and leaves the ordinary baseline due. Each refusal now leaves an audit entry with the condition that failed.

## Why this matters

This closes a gap where a restart and a merge during a long check could make the queue repeat work whose result was already proved. It does not expand what counts as proof or allow an unchecked tree to be treated as green. If a condition is uncertain, Local Verify continues with the full check.

## How to undo it

Reverting this correction restores the previous behavior: a first local green that finishes after main moves may fail to establish the baseline, and the child remains queued for a full check. No saved state needs migration.

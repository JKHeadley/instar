# What Changed

Local Verify can hand off a later change without repeating a full main check when its successful run covered the exact tree that will land. It reads and pins the current main base while the merge hold is active. If main moved, it requires a complete green run, matching verifier and policy evidence, and an exact prospective merge tree. If the evidence changes or is unavailable, the change gets a fresh full verification. A different tree after landing also triggers a full main check.

## What to Tell Your User

When two changes are checked in sequence, the second one can now use the checks it already passed if the first change lands exactly as expected. If the changes no longer match what was checked, the system runs the full checks again.

## Summary of New Capabilities

Stacked change handoffs can reuse a complete successful verification for the exact prospective landing tree, with current-base pinning and full-verification fallback whenever the proof does not match.

## Evidence

Focused Local Verify tests cover unchanged and moved main bases, exact and mismatched prospective trees, stale cached main, lease and health changes, hold transitions, and the full-verification fallback. Safe-merge tests cover the act-time base, head, state, draft and hold checks.

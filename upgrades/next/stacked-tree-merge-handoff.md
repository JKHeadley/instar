# What Changed

Local Verify can hand off a later change without repeating a full main check when its successful run covered the exact tree that will land. It checks the live main ref while the merge hold is active and again immediately before merging; it does not rely on GitHub's PR base field, which may be stale. Just before the merge call, it checks main health after those GitHub reads. If main moved, health is red, or evidence is unavailable, the change gets a fresh full verification. A different tree after landing also triggers a full main check.

## What to Tell Your User

When two changes are checked in sequence, the second one can now use the checks it already passed if the first change lands exactly as expected. If the changes no longer match what was checked, the system runs the full checks again.

## Summary of New Capabilities

Stacked change handoffs can reuse a complete successful verification for the exact prospective landing tree, with current-base pinning and full-verification fallback whenever the proof does not match.

## Evidence

Focused Local Verify tests cover unchanged and moved main bases, exact and mismatched prospective trees, stale cached main, lease and health changes, hold transitions, and the full-verification fallback. Safe-merge tests cover current live main when PR base metadata is stale, a moved live base, an unreadable main ref, and main turning red during the final GitHub reads; the merge callback is not invoked in that case.

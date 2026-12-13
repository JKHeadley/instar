<!-- bump: patch -->
## What Changed
A conversation-graph test that restores an old machine backup now waits, for a bounded and load-scaled time, until the restored machine has written its record of the other machine's newer evidence before its short-lived check process exits. If that record never appears, the test now fails with a named cause instead of a bare "file not found".

## Why
On a loaded test machine the check process could exit before its exchange with the other machine finished, which turned the Studio main check of 62c15b6d red on 13 Dec 2026.

## What Stays the Same
No product code changes; the other callers of the check helper behave exactly as before.

## What to Tell Your User
Nothing needs telling. This is a test-only fix.

## Summary of New Capabilities
No new capability.

## Evidence
Type check of the changed test file with the repository's compiler settings: the same ten errors before and after the change, none on the changed lines. No tests were run for this change.

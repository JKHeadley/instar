# What Changed

When Local Verify accepts a landed main commit by credit (the exact same contents were already tested), it now saves a receipt for that credit. After a restart, it checks the receipt against the commit, its contents, the saved test record, the verifier, policy, Node version and machine lease. When all of that still matches, the commit stays accepted instead of being run in full again. The time that decides when the next full main check is due keeps its original start, and the count of used credits is kept as it was. Anything missing, changed or out of date leads to the same full check as before. A deliberate full check that was asked for and has not run yet also removes the receipt, so a restart cannot skip it.

## What to Tell Your User

Restarting the verifier no longer makes it forget that the newest main commit was already accepted on tested evidence. This saves a long repeat check after an install when nothing else has changed. It does not relax any limit: the regular full check still comes due at the same time, and used credits stay used.

## Summary of New Capabilities

Local Verify keeps a proved main credit across a compatible restart, restoring the original baseline time and credit count from saved evidence, and falls back to a full main check when that evidence is incomplete or does not match.

## Evidence

Tests were written for four repeated restarts, the credit ceiling, baseline age for both evidence kinds, twenty-one incompatible or altered receipts, incomplete local evidence, a changed head, a main that moved during the proof, and a deliberate full check owed before the credit, asked for after it, asked for during the restart proof, or whose receipt removal could not be saved. They have not been run yet: this change was prepared edit-only, and the test screen runs them before publication.

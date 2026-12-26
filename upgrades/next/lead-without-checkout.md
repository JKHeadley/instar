<!-- bump: patch -->
## What Changed

A machine without an instar source checkout can now lead Local Verify when it held the lead at server start and has test machines in `monitoring.localVerify.peers`. The verifier, the status loop and the merge watcher ask the same function. While such a machine does not lead, it is built as the peer it was before.

## What to Tell Your User

If you run Local Verify on more than one computer, the second one can now also test and merge changes when it has to take over from the first.

## Summary of New Capabilities

No new setting and no new route. `monitoring.localVerify.peers` on the reserve names the machines it hands tests to when it leads.

## Evidence

Looked at on the reserve machine on 26 December 2026, 12:50: no source folder, the installed merge script present, its own copy of the repository present, the server signed in with the landing account. The three places in the program each stop without a source folder. The new cases fail on the program before this change. With the lead checks taken out, the cases for a lost lead fail and the case that merges while leading passes.

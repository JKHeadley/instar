<!-- bump: patch -->
## What Changed
Tests only, no product change. The Antigravity end-to-end test for a held message that is answered after a quota wall lifts failed on loaded machines while passing alone. Its second part marked a new wall one second before "now", but the last reading the quota gate had judged was the 80% reading from the first part. On a fast machine that reading was taken less than a second earlier, so it counted as coming after the wall and nothing happened. On a loaded machine more than a second passed, so the gate correctly treated it as room shown just before an exhaustion and marked the account suspect. A reading from the command-line usage check alone cannot clear that suspicion before the window resets, so the next placement fell back instead of lifting the wall. The test now has the gate judge the empty reading before it marks the wall (as the next admission would in real use), and each lift step uses one clock value for its reading, placement and finish. Its wait for the replay now stretches with machine load like the shared test waits.

## What to Tell Your User
Nothing for you to do. A test that sometimes failed on busy machines now gives the same result however busy the machine is, so full test runs no longer need a retry for it.

## Summary of New Capabilities
None.

## Evidence
Full runs on 11 December 2026 failed this file twice on two machines (Studio about 02:30 PT, M5 about 03:32 PT) with "expected 'fallback' to be 'antigravity'" at line 307; it passed alone each time. The cause is the pre-exhaustion suspect rule in src/providers/adapters/antigravity-cli/quotaFailover.ts (markWalled, within the 90-minute suspect window) together with readingFor, which clears that suspicion only when a usage-page reading and a command-line reading agree.

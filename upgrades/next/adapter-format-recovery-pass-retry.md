<!-- bump: patch -->
## What Changed
One Telegram format test holds a reply back for a moment and checks that it keeps its formatting when it is sent later. It made one recovery try and failed if that try was skipped, which happens when the machine is busy (the message store's write lock was taken, or another recovery pass was running). Now it tries again every 100 ms, for up to about ten seconds, but only when a try was skipped without touching the reply. It still requires exactly one send with the formatting intact. No product code changes.

## What to Tell Your User
Nothing changes for you. Test runs fail at random less often, so changes reach you sooner.

## Summary of New Capabilities
No new capability.

## Evidence
The test failed this way on 1 Dec, 9 Dec and 13 Dec 2026; the 13 Dec failure cost a 40-minute full test run. The cause is read from the source and not reproduced.

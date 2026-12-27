<!-- bump: patch -->
## What Changed

The two tests of the outage notice, the test of the stall recovery and the test of the browser skill wait less. The sender of Telegram messages has one new option in the code for the pause between two reads of its settings. No setting in the agent file reaches it.

## What to Tell Your User

Nothing. This only makes our own tests faster.

## Summary of New Capabilities

None.

## Evidence

- The change: 624 of 624 cases pass in 53 files, 0 skipped.
- The change: 117 of 117 cases pass in 4 files, 0 skipped.
- Damaged on purpose (a frozen session counts as recovered; a switched-off notice counts as on; the check for a running job is off): 111 of 116 cases pass, exactly 5 fail.
- Damaged on purpose (a lock that is in use is taken away; and the damage named below): 103 of 104 cases pass, exactly 1 fail.

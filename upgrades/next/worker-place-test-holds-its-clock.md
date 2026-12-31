<!-- bump: patch -->
## What Changed

The test file for the two worker places holds the monotonic clock still, so a slow write between the memory reading and the start no longer turns a case red.

## What to Tell Your User

Nothing. Only a test changed.

## Summary of New Capabilities

None; a test became steadier.

## Evidence

- The change: 16 of 16 cases pass in 1 files, 0 skipped.
- The change: 16 of 16 cases pass in 1 files, 0 skipped (our Linux machine, result slotclock2G).
- The change: 16 of 16 cases pass in 1 files, 0 skipped (our Linux machine, result slotclock3G).
- The change: 16 of 16 cases pass in 1 files, 0 skipped.
- Damaged on purpose (the clock jumps by 2.001 seconds between the memory reading and each start): 2 of 16 cases pass, exactly 14 fail.

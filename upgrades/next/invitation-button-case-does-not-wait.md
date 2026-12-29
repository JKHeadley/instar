<!-- bump: patch -->
## What Changed

The production path test of the pairing handshake no longer waits out the two pauses before an invitation button is sent again. It checks their exact lengths instead.

## What to Tell Your User

Nothing. Only a test changed.

## Summary of New Capabilities

None; a test became quicker.

## Evidence

- The change: 12 of 12 cases pass in 1 files, 0 skipped.
- Damaged on purpose (the pause of 30 seconds is taken out of the program): 11 of 12 cases pass, exactly 1 fail.
- Damaged on purpose (the second pause lasts 20 seconds instead of 30): 11 of 12 cases pass, exactly 1 fail.
- Time: the file took 48 to 52 seconds in the full runs of our test machine. With the change it took 13.4 seconds on a free machine of GitHub, and the case itself 0.2.

<!-- bump: patch -->
## What Changed

The setting `monitoring.localVerify.laneShards.keepCode` and the store of compiled packages behind it are gone. The trial of 27 December 2026 showed no less test time. It was off by default; a machine that still has the setting ignores it.

## What to Tell Your User

Nothing. This concerns only machines that test changes to Instar, and the setting was off.

## Summary of New Capabilities

None. A setting of the test line that brought no gain is gone.

## Evidence

- The change: 4,456 of 4,456 cases pass in 186 files, 0 skipped.
- The change: 744 of 744 cases pass in 21 files, 0 skipped.

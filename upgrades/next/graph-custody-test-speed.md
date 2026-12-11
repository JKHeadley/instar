<!-- bump: patch -->
## What Changed
The unit test file `tests/unit/graph-custody-paged-core.test.ts` was the slowest file in the unit lane, at about 212 seconds. The custody stores it drives flush every file they read or write to the drive, along with every parent folder. On macOS each flush is a full drive flush, which costs about 6 ms on an idle machine and more on a loaded test machine. The test now swaps the real flush for a check that the file descriptor is still valid, so a bad descriptor fails exactly as before. Production code is unchanged.

## Why
This file alone took about 3.5 minutes of every full local test run, the pipeline's bottleneck line.

## What Stays the Same
Every assertion and fixture is unchanged. Every case still builds its own fresh instance and state folder, and all identity, readback, quarantine and namespace checks still run against real files. Only the call that forces bytes to physical storage is skipped, and a unit test cannot check that call anyway, because it never simulates power loss.

## What to Tell Your User
Nothing needs telling. This is an internal test speed change; nothing changes for the user.

## Summary of New Capabilities
No new capability.

## Evidence
A measurement on the Studio under load average 23 gave 5.8 ms per file flush and 5.9 ms per folder flush, against 0.017 ms per descriptor check. The 11 December Local Verify file timings show this file at 211669 ms and 186830 ms.

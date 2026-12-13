<!-- bump: patch -->
## What Changed
The integration test file `tests/integration/conversation-graph-replication-contexts.test.ts` timed out in three full main runs since 9 December and passed alone each time; it is also one of the slowest integration files at 114 to 199 seconds. Its default multi-page case certifies 112 real history rows, and for every row the graph source, witness, transfer and context stores write several files and flush each file plus its folder to the drive. On macOS each flush is a full drive flush, about 6 ms on an idle machine and far longer on a loaded test machine. The test file now swaps the real flush (the sync and async forms) for a check that the file descriptor is still valid, so a bad or closed descriptor fails exactly as before. Production code is unchanged.

## Why
A timed-out run on main has to be retried, and a retried run cannot set the no-retry baseline that merges are measured against. 41% of green main runs needed a retry.

## What Stays the Same
Every assertion, row count, page-size check, restart and signed-peer repair step is unchanged, and every file is still written and read back on a real disk. Only the call that forces bytes to physical storage is skipped in this one file, and an in-process test cannot check that call anyway, because it never simulates power loss. The 360-second limit already on main stays as it is.

## What to Tell Your User
Nothing needs telling. This is an internal test speed change; nothing changes for the user.

## Summary of New Capabilities
No new capability.

## Evidence
Local Verify failure records a44798ed, 30419f8b, 2bd7997f and a717970c all show "Test timed out in 180000ms" for the two-page repair case, with file timings of 204 to 209 seconds. The sibling unit file graph-custody-paged-core measured 5.8 ms per file flush and 5.9 ms per folder flush against 0.017 ms per descriptor check under load average 23. The saving here is estimated, not yet timed: roughly 30 to 90 seconds per run, more on a loaded verifier.

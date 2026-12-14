<!-- bump: patch -->
## What Changed
The integration test file `tests/integration/graph-source-paged-history-held.test.ts` no longer waits on real drive flushes. It uses the same test-only flush bypass that `conversation-graph-replication-contexts.test.ts` already uses on main, and it now checks after its cases that the real flush functions are back.

## Why
This file timed out in a full main run (860f441b, 14 Dec: one case reached its 120 s limit; both isolated reruns passed in about 6 s). A Mini measurement on 14 Dec showed real flushes drive its slowdown, and that the cost grows when other test processes flush at the same time: 6.0 s alone and 14.3 s beside two other integration shards without the bypass; 3.4 s and 4.5 s with it.

## What Stays the Same
Every case, assertion and step is unchanged, every file is still written and read back on a real disk, and the case that starts a separate process still runs that process with real flushes. Only the in-process call that forces bytes to physical storage is skipped. No production code changes.

## What to Tell Your User
Nothing needs telling. This is an internal test speed change; nothing changes for the user.

## Summary of New Capabilities
No new capability.

## Evidence
Mini, 14 Dec 08:40-08:45 PT, integration config, one worker, push node v24.22.3, own checkout per invocation; main 3f808b20 against the same file with this bypass; beside shards = the 44 and 11 files that ran beside it on shards 2 and 3 in 860f441b. File times: alone 6.02 s / 3.43 s; beside 14.27 s / 4.48 s. All runs passed.

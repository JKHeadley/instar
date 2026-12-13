<!-- bump: patch -->
## What Changed
The graph replication tests no longer fail just because the machine running them is busy. Their pretend peer machines run inside the same test process, and each call to one had a fixed 5-second limit, so on a loaded machine a call could run out of time with no peer down. The tests now give those calls 30 seconds. The limit the real agent uses between machines stays at 5 seconds.

## What to Tell Your User
Nothing changes for you. This removes a cause of false test failures that held up updates.

## Summary of New Capabilities
No new capability. The graph replication runtime takes an optional per-call peer deadline; production leaves it at 5 seconds.

## Evidence
Studio main check on a53ed93f, 12 Dec 2026 11:50 PT: 8 integration failures in 5 files, six of them graph-peer-unavailable or graph-bootstrap-peer-unavailable from the fixed 5 s peer call, 68 s after an install. The same head passed on the second machine, and the same tree passed for #4625. A new integration case shows a 6.5 s peer now answers on the first address under the fixture deadline, while the existing replay case keeps proving the production 5 s path.

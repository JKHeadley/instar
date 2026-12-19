<!-- bump: patch -->
## What Changed

`instar dev:profile-node`, run with native Apple Silicon Node (darwin-arm64), no longer profiles a process unless `--force` is given. On M4 and later chips, the profiler's sampling signal can land while the embedding model runs and kill the profiled process with an illegal-instruction error, so profiling a live agent server could take it down. The command now stops before touching the target and explains the risk. `--force` keeps the old behavior for that run. Linux and Intel Macs are unchanged. The check reads the architecture of the Node running the command: an Intel (x64) Node under Rosetta on an Apple Silicon Mac reports x64 and is not checked, even when the target is a native arm64 server.

## What to Tell Your User

Nothing, unless you profile your agent's server yourself with native Apple Silicon Node: the profiling command now asks you to add the force option first, because it could crash the server.

## Summary of New Capabilities

A `--force` flag on `instar dev:profile-node`.

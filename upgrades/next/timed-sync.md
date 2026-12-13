<!-- bump: patch -->

## What Changed

Slow synchronous file and CPU work inside the server is now recorded in logs/sync-calls.jsonl beside slow child processes. Eighteen places that profiles, file sizes or call rates point to run through `timedSync(label, fn)`, which returns or throws exactly what the work does and writes one line only when it took the recorder's threshold (250 ms by default) or more: fn `fs`, a fixed label in `cmd`, the duration and the caller. The recorder also writes a start line at each server start, warns once when it cannot install or write, carries its fault count on later lines, limits each kind to 60 lines a minute, holds at most 200 lines of each kind waiting for the disk, names the process on every line, and keeps the log in two files of at most 512 KB each (it was one file, reread and trimmed to 500 lines).

## What to Tell Your User

Nothing to do. If your agent's server freezes, its log can now name more of the code that held it.

## Summary of New Capabilities

`logs/sync-calls.jsonl` also names slow synchronous file work by place, such as `EvolutionArchive.write` or `CommitmentTracker.saveStore`, and shows when the recorder started and whether it has failed to write.

## Evidence

Laptop CPU profiles of 27 November 2026 and the file sizes behind each place. Before: a freeze in file work left no line, and an empty log could mean no recorder. After: unit and integration tests drive the rules in the spec's test list, through the real writer where it matters, and an e2e file checks that startServer installs it first. Cost numbers are in the pull request.

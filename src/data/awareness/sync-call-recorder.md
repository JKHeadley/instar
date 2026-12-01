---
title: Slow synchronous calls are recorded
---
When the server freezes (the sleep detector logs a drift, /health stops answering), read `logs/sync-calls.jsonl` first. Every synchronous child process the server ran (execFileSync, spawnSync or execSync) that held the event loop for 250 ms or more is one line there: the command's basename, how long it took, and the caller's function, file and line. No arguments or paths are recorded. Group the lines by caller to find what keeps freezing the loop. Never run `instar dev:profile-node` on a live agent server: V8's profiler samples with SIGPROF, which has crashed a live server running onnxruntime, and it leaves a loopback inspector port open until that process restarts, which any local account can attach to.

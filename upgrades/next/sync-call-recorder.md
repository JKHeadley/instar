<!-- bump: patch -->

## What Changed

The server now records every synchronous child process it runs (execFileSync, spawnSync and execSync) that holds its event loop for 250 ms or more. Each one is a line in logs/sync-calls.jsonl with the command's basename, the duration, and the caller's function, file and line. Arguments, full command lines, paths and output are never recorded. It costs about 39 ns per call, measured, against roughly 2 ms for the spawn itself. At most 60 lines are written per minute, and the file keeps its last 500. It is on by default and can be turned off with monitoring.syncCallRecorder.enabled: false. The help text for instar dev:profile-node now warns that it can crash a live server and leaves an inspector port open.

## What to Tell Your User

If your agent's server sometimes freezes for a few seconds, it now writes down which helper program and which part of its code caused it, so the freeze can be fixed properly. You don't need to do anything.

## Summary of New Capabilities

A slow-synchronous-call log that names the command and caller behind event-loop freezes, with a feature note telling agents to read it during a freeze.

## Evidence

On 2026-11-29 the Studio, the M5 and the Laptop all showed event-loop freezes of 8 to 64 s at low CPU, with native samples inside SyncProcessRunner::Spawn under timer callbacks. Only 118 of 473 synchronous spawn call sites go through withSyncOp. tests/unit/SyncCallRecorder.test.ts covers:
- recording only above the threshold, with the basename and the caller, and no arguments or paths;
- an unchanged result and error;
- a throwing writer that is counted, not thrown;
- the per-minute cap and the dropped count;
- idempotent install and uninstall;
- a real ES-module named import of execFileSync recorded after install.

The cost measurement (off and on, two rounds each, on the M5) is in upgrades/side-effects/sync-call-recorder.md.

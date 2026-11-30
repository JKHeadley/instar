<!-- bump: patch -->

## What Changed

When the server notices that its event loop was frozen for 5 seconds or more, it now watches its own work for one minute and records every piece of work that held the loop for over a second, together with where in the code it was scheduled. It writes one line to logs/drift-profiles.jsonl. It reuses the same safe timing method the server already uses during boot. It does not use Node's CPU profiler, which crashed the server before on these Macs, and it opens no debugging port. It runs at most once every 10 minutes, keeps the file to its last 200 lines, records only code names, short file paths and line numbers, and never restarts or blocks anything. It is on for development agents and off elsewhere, controlled by monitoring.driftProfiler.enabled.

## What to Tell Your User

If your agent's server sometimes freezes for a few seconds, it now records which part of its own code caused it, so the freeze can be fixed properly instead of guessed at. You don't need to do anything.

## Summary of New Capabilities

A freeze profiler: after an event-loop freeze, it names the callbacks that held the loop and where they were scheduled, in a small bounded log.

## Evidence

On 2026-11-29 the Studio, the M5 and the Laptop all showed repeated event-loop freezes of 8 to 64 s at low CPU (the SleepWakeDetector drift lines; the Laptop, for example, at 01:43:48 to 01:49:13Z and again after each restart). Native samples showed synchronous child spawns and file calls under timer callbacks, but no JavaScript names. tests/unit/DriftProfiler.test.ts includes a test with a real attributor: a timer that holds the loop for 700 ms is recorded with a scheduling stack naming the test file, plus tests for the threshold, one window at a time, the cooldown, bounded output, shortened paths and error containment. tests/unit/SleepWakeDetector.test.ts covers the new drift event.

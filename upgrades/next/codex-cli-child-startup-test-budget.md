<!-- internal-only -->

## What Changed

The Codex CLI child cleanup test now waits up to ten seconds for its stand-in process to start during the parallel full suite. Its cancellation and process-exit checks are unchanged.

## Evidence

The three-second wait failed in the parallel full suite while the same test passed by itself. The updated test is checked in the full suite before this branch is pushed.

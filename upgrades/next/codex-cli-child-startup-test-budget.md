## What Changed

The Codex CLI child cleanup test now waits up to ten seconds for its stand-in process to start during the parallel full suite. Its cancellation and process-exit checks are unchanged.

## What to Tell Your User

The history search update includes a more reliable automated cleanup check. This test-only adjustment does not change the app's behavior.

## Summary of New Capabilities

No new capability. The existing child process cleanup test now allows for slower startup under parallel test load.

## Evidence

The three-second wait failed in the parallel full suite while the same test passed by itself. The updated test is checked in the full suite before this branch is pushed.

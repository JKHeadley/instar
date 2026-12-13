# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The local pre-push smoke hook now prints one diagnostic line, `PRE_PUSH_SMOKE_DISCOVERY`, giving the selection mode, the outcome (no changes, broad skip, zero tests, discovery failed or selected), how long test discovery took in milliseconds and the changed file, test file and test case counts. Counts that are not known print as `unavailable`, never as zero. The line is printed before any test starts and holds no file names, error text, environment values or commands. Test selection, caps, exit codes and the existing messages are unchanged, and nothing is stored.

## What to Tell Your User

Nothing for you to do. When I check my work before sending it, I now note how long it took to pick the tests and how many it picked, so I can see where that step is slow. Which tests run, and what counts as a pass, stay the same.

## Summary of New Capabilities

- One `PRE_PUSH_SMOKE_DISCOVERY` line per pre-push smoke run with mode, outcome, monotonic elapsed time and counts.

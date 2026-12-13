<!-- bump: patch -->
## What Changed
Local Verify now writes a little more about the machine's state into each run's log, so a slow run can be explained afterwards. The existing load sample taken 30 seconds after the first test lane starts now also records the host's available memory, how much swap is in use, and how much memory the agent server is using; these three fields were always present but always empty. Each test lane part of a run (the unit, integration and e2e test processes) also gets two new `step-load` log lines, one when it starts and one when it ends, carrying the same three readings, the one-minute load average and the time of the reading. The short install and build-and-lint steps are not sampled, so the readings do not add load to the steps around them. On macOS the readings come from `vm_stat`, `sysctl vm.swapusage` and `ps`; on Linux from `/proc/meminfo` and `ps`; elsewhere free memory only. The agent server is found through the machine agent registry, the file the server records its process id in at boot. Each reading is capped at 2 seconds and is written as empty when it cannot be read.

The two slow recovery-installation integration test files also record, for each test, how long its setup took and how long the test itself took. Vitest's JSON report keeps this as `phaseTiming` on each test result, and the Local Verify run already keeps that report.

## Why
Some Local Verify lanes on the Studio take far longer than usual, and the run log could not say whether host load, memory pressure, swap or the agent server was the cause. That machine time is lost without an explanation to act on.

## What Stays the Same
No test selection, worker count, deadline or verdict changes. The readings never hold up a step: they run alongside it and are logged when they finish. A failed or slow reading writes empty values and nothing else. No assertion, timeout or test order changes in the two recovery test files.

## What to Tell Your User
Nothing needs telling. This adds diagnostic detail to the test line's own logs so slow runs can be explained; nothing changes for the user.

## Summary of New Capabilities
No new user-facing capability. The Local Verify run log gains step-load events and filled host memory, swap and server memory fields in its load sample.

## Evidence
Unit tests in `tests/unit/localVerify/runLoadSample.test.ts` cover the vm_stat, swap, meminfo and ps parsers, each failing read as empty, the registry lookup of the server, and the sample's new fields. `tests/unit/localVerify/orchestrator.test.ts` checks one start and one end step-load event per lane part, none for npm-ci or build-lint, with the steps and verdict unchanged, and empty values from a failing reader. `tests/unit/phaseTiming.test.ts` checks the setup and body timing on a test's meta. Authored, not run by the author.

# More Parallel Test Processes on Machines With Spare Capacity

**Change class:** correction — corrects: observed: on 18 Dec 2026 the M5 took 18m02s on #4762 at the previous shard limits with median CPU use of 49.2 percent — surface: Local Verify per-machine lane shard limits

## What this is

A test machine can divide a large test suite among several processes. Each process handles part of the work.

## What changes

A machine can use up to ten processes for integration tests and eight for end-to-end tests. The defaults stay at two and three. Check stored settings because values above the old limits may now take effect.

## Why it matters

Integration took more than sixteen minutes of an eighteen-minute run on the M5. Adding processes might shorten that wait. Too many can slow the entire run, so we will measure each step. The Studio must update first, followed by both peers, so they agree on which test results to accept.

## How to undo it

Restore the machine's last working settings between runs. Undoing the software change also requires updating all three machines together.

## Seen before

- **Searched:** Earlier reviews of how tests are divided.
- **Found:** 2026-10-27 (local-verify-balanced-shards) and 2026-11-24 (local-verify-five-integration-shards).
- **Differs:** Both kinds of tests now have room for larger trials.

## What to decide

No action is needed from the owner.

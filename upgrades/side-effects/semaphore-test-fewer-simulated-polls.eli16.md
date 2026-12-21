# Two Pretend Waits Check Less Often

**Change class:** correction — corrects: observed: two cases of the host semaphore test poll real files about 840 times to pass 70 simulated minutes, which took 32 of the file's 51 seconds — surface: the poll interval those two cases give the semaphore

## What this is

One test checks how test runs queue for a free place. Two of its cases pretend that 50 and 20 minutes pass.

## What was slow

The pretend time costs nothing, but the test looked at real files every five pretend seconds. That made about 840 looks and took 32 seconds.

## What changes

The two cases look every 30 and every 20 pretend seconds. They check the same things.

## How to undo it

Revert the change. The agent itself is not touched.

## Seen before

- **Searched:** the history of host-test-runner-semaphore.test.ts
- **Found:** 2026-10-23, #2310, and 2026-10-28, #2449, added these two cases with the default five-second poll; 2026-12-17, commit 4fbc2577fd, changed the process ids of its fixtures
- **Differs:** no earlier change looked at how many polls a simulated wait needs

## What to decide

No action is needed from the owner.

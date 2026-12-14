# Skip real restart delays in updater failure tests

**Change class:** correction — corrects: observed: Scaling recorded a weighted 14.055 seconds for tests/unit/auto-updater-failures.test.ts in Studio history — surface: unit test runtime only

## Decision

When the updater needs to restart, it records the request and pauses for two seconds before committing it. The tests already used a simulated clock, but it followed real time. Each successful restart therefore held a test worker for two seconds.

The helper starts one update check, advances the clock by the two seconds that a silent restart needs, and waits for the original check to finish. A thrown error still reaches the test. The tests use a local fake update service and have no session manager.

## Side effects

If a future update starts doing asynchronous work outside the simulated clock before scheduling the restart, the test could time out. Check the point at which it schedules the pause before changing the advance.

Over-blocking would appear as a test timeout. Under-blocking would mean checking the result too early. The separate test for simultaneous updates still pauses the first update while it starts the second. It checks that the second update is skipped before releasing the first one. A successful update always enters the restart path, even when the result says no restart is needed. After releasing the first update, the test advances the clock through that pause too.

## Interactions and rollback

The test runner restores real time between cases. No product timer, fixed wait allowance or installed file changes. Revert the change to `tests/unit/auto-updater-failures.test.ts` to restore the previous timing.

## Test and awareness inventory

All existing cases and assertions remain. No new user capability needs documentation.

## Seen before

Searched: tests/unit/auto-updater-failures.test.ts, its clock setup, the fixed wait baseline and Scaling's unit wait inventory.
Found: 2026-12-14 the inventory identified 14.055 weighted seconds for this file.
Differs: the inventory measured runtime. This change drives the clock in the test itself.

## Second-pass review

**Reviewer:** Token Pacing concurred on 14 Dec 2026. All ten individual checks use the helper. The concurrent case advances only after releasing the first update. All original assertions remain.

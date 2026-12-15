# Simulate slow Telegram recording stages in deadline tests

**Change class:** correction — corrects: observed: Scaling recorded 24.605 weighted seconds in Studio history for tests/unit/telegram-origin/origin-stage-deadlines.test.ts — surface: unit test runtime only

Counted limit changed: 332 -> 331 (the stage test allowance falls from one to zero); tests that assert the old value: none found, search used: `git grep -nE 'test-fixed-wait-ratchet.baseline|\b332\b|origin-stage-deadlines.test.ts' -- tests/unit tests/integration tests/e2e`. The fixed wait test reads perFile and treats missing entries as zero.

## Decision

Tests deliberately slow down a database write, a backup write or admission to send. Waiting in real time made each deadline test occupy a worker while the simulated delay elapsed.

After the real worker opens, use a simulated clock for timeout and interval callbacks. The slow operation yields once so the service can start its deadline timer. Advance the clock by the original delay and then continue the operation. The clock also follows real time during database work.

## Side effects

A timeout could reject a working change. Checking too early could hide a failure. The service still races the actual deadline against the operation. The same slow stage must hold the send under a short deadline and allow it under a generous one. The database worker, signing, timestamps and checks of network calls remain intact.

A change in when the service starts its deadline could affect the simulated delay. The short and generous cases would then disagree with their expected outcomes. The test restores real timers even if closing the store fails.

## Interactions and rollback

Only the test runner controls this clock. There is no new decision about sending messages or restarting services. Each test restores real time. There are no user, installation, or cross-machine changes. Revert this test change and its records to restore the previous timing.

## Test and awareness inventory

All existing cases and assertions remain. No product capability changes.

## Seen before

Searched: tests/unit/telegram-origin/origin-stage-deadlines.test.ts, its timer setup, the fixed wait baseline and Scaling’s unit wait inventory.
Found: 2026-12-14 the inventory recorded 24.605 weighted seconds for this file.
Differs: the inventory measured the whole file. This change targets only the deliberate delays.

## Second-pass review

**Reviewer:** Token Pacing concurred on 14 Dec 2026. The service arms the deadline synchronously before the simulated advance. The store timeout remains longer than each advance. Teardown restores the clock.

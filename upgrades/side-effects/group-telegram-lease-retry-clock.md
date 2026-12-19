# Side-Effects Review — Telegram Lease Retry Clock Group

**Version / slug:** group-telegram-lease-retry-clock
**Change class:** no-behaviour-change — only tests advance the lease retry clock. Real delivery rules and timers are unchanged.

## What this composition holds

One change to tests/unit/telegram-origin/lease-freshness-lapse.test.ts. Its review is in telegram-lease-retry-clock.md.

## Decision points

The test uses the existing shared clock in the storage worker. It reads the recorded deadline and checks that the worker excludes the message one millisecond earlier and selects it at the deadline. The recovery pass still waits for lease ownership. The test checks that the network sees no premature request and sees exactly one successful send after recovery.

## Self-action

unbounded-self-action: none. The test adds no recurring work.

## Signal vs authority

The production decision is unchanged.

## Multi-machine posture

All changes are local to the test fixture.

## Rollback cost

Revert the member and its records together.

## Seen before

- **Searched:** The history of tests/unit/telegram-origin/lease-freshness-lapse.test.ts and earlier test clocks.
- **Found:** 2026-12-14 tests/helpers/clockedOriginWorker.ts in #4702 and 2026-12-12 lease test changes in #4648.
- **Differs:** The worker clock already existed. This applies it to the two manual lease recovery cases and checks both sides of the deadline.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. The independent source review passed for this test file.

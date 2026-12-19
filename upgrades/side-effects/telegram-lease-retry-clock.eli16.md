# Telegram Lease Retry Clock

**Change class:** no-behaviour-change — only tests advance the lease retry clock. Real delivery rules and timers are unchanged.

## What this is

Two Telegram recovery tests check the exact moment a held message becomes eligible for another attempt without waiting for real time to pass.

## What changes

Three waits of 2.2 seconds each slowed the tests and never checked what happened just before a message became eligible. The test uses the existing shared clock in the storage worker. It reads the recorded deadline and checks that the worker excludes the message one millisecond earlier and selects it at the deadline.

## Why it matters

The recovery pass still waits for lease ownership. The test checks that the network sees no premature request and sees exactly one successful send after recovery.

## How to undo it

Revert the test change to restore the original waits.

## Seen before

- **Searched:** The history of tests/unit/telegram-origin/lease-freshness-lapse.test.ts and earlier test clocks.
- **Found:** 2026-12-14 tests/helpers/clockedOriginWorker.ts in #4702 and 2026-12-12 lease test changes in #4648.
- **Differs:** The worker clock already existed. This applies it to the two manual lease recovery cases and checks both sides of the deadline.

## What to decide

No user action is needed.

<!-- bump: patch -->
## What Changed

The Telegram history test now checks both sides of the retry deadline without waiting half a minute.

## What to Tell Your User

This changes a test only. Delayed replies still follow the same schedule.

## Summary of New Capabilities

The test can detect a history entry or delivery that happens one millisecond early.

## Evidence

The recovery case in tests/unit/telegram-origin/recovered-history-format.test.ts checks the storage worker, the simulated send, HTML emphasis and the original text in history. A second pass checks that nothing was duplicated.

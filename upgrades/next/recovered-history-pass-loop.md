<!-- bump: patch -->

## What Changed

A Telegram recovery test no longer fails at random on a busy test machine. The test holds a message because Telegram has no room yet, waits until it is due, and then asked the agent to recover held messages exactly once, expecting "one sent". But a recovery pass is allowed to leave a message for the next pass, and on the Mac Studio test line one pass came back with "processed 0, recovered 0" (it failed an unrelated pull request on 29 November). That run's log was not kept, so the exact reason that pass skipped is not known; the test now records what would tell the possible reasons apart. The test now runs recovery passes until one sends the message, within 15 seconds, and if none does it fails with every pass, the stored attempts, what the store considers recoverable, and the runtime's warnings. When it needs more than one pass it says so in the log, so a repeated skip stays visible. Every check of the result is unchanged: one network call, the HTML formatting, and the history written once. No product code changes.

## What to Tell Your User

Nothing changes for you. A test that failed at random on the test line now runs reliably.

## Summary of New Capabilities

None. A test-only repair.

## Evidence

The failure was a single recoverHeld() call returning { processed: 0, recovered: 0 } after the hold was due. TelegramOriginRuntime.recoverHeld can skip a due operation before counting it in three ways: a throw caught by the per-candidate catch (it warns "recovery retained operation"), the reservation finding it not yet eligible, or OriginStoreBackend.reserveRecoveryAttempt answering false on a busy write lock. An independent review found the busy path unlikely in this harness (one worker connection), so the cause is left open and the new failure message carries what separates them. The repaired file passed 3 of 3 runs on the M5. The failed run's log was no longer available on the Studio.

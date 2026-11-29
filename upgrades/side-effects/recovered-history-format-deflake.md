# Side-Effects Review — recovered-history-format test waits for the outcome

**Version / slug:** `recovered-history-format-deflake`
**Date:** `2026-11-29`
**Author:** `echo (Telegram Parity; routed by echo-feedback-reports d7062c81)`
**Second-pass reviewer:** `not required`

## Summary of the change

Tier 1, test only. In `tests/unit/telegram-origin/recovered-history-format.test.ts`, the test no longer expects one `recoverHeld()` call to report `recovered: 1`. `recoverHeld()` returns `{processed: 0, recovered: 0}` at once while another recovery pass is in flight (src/messaging/telegram-origin/TelegramOriginRuntime.ts:929-930), and the runtime runs its own passes (lease retry :891-905, sentinel). So the test now drives `recoverHeld()` until the held send has gone out once, with a 30 s deadline, and waits for no pass to be in flight before the "nothing left" check. Every outcome assertion is unchanged: one network call, HTML parse mode, the formatted text, and history written once. Failure seen: Studio Local Verify run of #4126 at 09:43 PT, 2026-11-29. Size: 1 file, +7 / -1 lines, 1 commit.

## Decision-point inventory

None. Test only.

## 1. Over-block

No block/allow surface; not applicable.

## 2. Under-block

The test no longer proves that the explicit `recoverHeld()` call is the one that sent the message, only that the held send went out exactly once. That is the behaviour the test is named for ("replaying sealed HTML once"). The explicit-call path is still exercised by the loop, and its no-duplicate guarantee by the final `recovered: 0` check.

## 3. Level-of-abstraction fit

The fix is at the test, where the false assumption was. The runtime's single-flight early return is correct behaviour.

## 4. Signal vs authority compliance

Not applicable: no runtime decision point.

## 5. Interactions

None outside this file.

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable: a test only.

## 8. Rollback cost

Revert the commit.

## Class-Closure Declaration

Not applicable: test-only timing fix.

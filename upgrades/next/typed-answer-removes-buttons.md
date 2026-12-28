# A typed answer takes the buttons away

## What Changed

The check on outgoing Telegram calls refuses every method it does not know. It did not know the call that changes only the buttons under a message. A typed answer therefore arrived, but the buttons of the answered question stayed. The same call updates the buttons on Work Board cards and pairing questions. The call is now on the list, and so is the question how many messages wait at Telegram. An unknown method is still refused.

## What to Tell Your User

When you type an answer instead of tapping it, the buttons under that question now go away.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the change but with the new tests, on a Windows machine on 28 December 2026: exactly the planned 2 cases fail, one in tests/unit/telegram-egress-boundary.test.ts and one in tests/e2e/answer-buttons-alive.test.ts. The other 78 cases of the two files pass. With the change, on a Mac mini on the same day: all 476 cases of 32 named files pass (304 unit, 91 integration, 81 end to end), none was skipped. The cases replace the network, so they do not show Telegram itself.

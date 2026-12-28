# A late tap no longer adds a second answer

## What Changed

When a tap on a question fails, the owner types the answer. The buttons can stay under the question. A later tap on them reached the session as a second answer, because the typed answer counted only when the question was the last message of the agent. Now an offered answer typed after the question makes a later tap change nothing, whatever the agent sent in between. If the owner wrote other words after the question, the tap reaches the session together with the last of those words, never alone. This also holds for a message that has nothing to do with the question.

## What to Tell Your User

If you type your answer and tap an old button later, the tap no longer sends a second answer. If you wrote something else after the question, your agent gets the tap and your words together and asks if it is unsure.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the change but with the new tests, on a Mac mini on 28 December 2026: exactly the planned 15 cases fail, 6 in tests/unit/answer-buttons.test.ts and 9 in tests/e2e/answer-buttons-alive.test.ts, among them the seen order with our own notice in between. The other 57 cases of the two files pass. With the change, on the same machine and day: all 592 cases of 34 named files pass (361 unit, 128 integration, 103 end to end), none was skipped. The cases replace the network, so they do not show Telegram itself.

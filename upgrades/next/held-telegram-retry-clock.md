<!-- bump: patch -->
## What Changed

The test for delayed Telegram replies checks the exact moment a retry becomes eligible. It moves a test clock forward instead of sleeping through two retry intervals.

## What to Tell Your User

Telegram delivery timing stays the same. The test checks that a delayed reply keeps its formatting and goes out exactly once.

## Summary of New Capabilities

This is a test improvement only.

## Evidence

The two automation cases in tests/unit/telegram-origin/adapter-authored-format.test.ts use the real storage worker and a simulated Telegram endpoint. They check the stored deadline, early refusal, delivery at eligibility, a repeat recovery pass, HTML and topic history.

# A message typed late into a busy session is recorded as handed over

## What Changed

Before: a message that waited in a busy session stayed "handoff-failed" for good. After: it becomes "handed-off" when the session has proved that it was typed. A message that was never typed stays failed.

## What to Tell Your User

My records no longer call a message from another agent lost when it only had to wait a moment for a busy session.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 2026-12-26 a message of another agent waited 43 seconds in the prompt of a busy session and was then typed. The record kept "handoff-failed", although the server had the proof seconds later. Whoever reads the records sees a lost message that was not lost, and looks for it. One new case in tests/unit/a2a-inbound-id-ledger.test.ts with four messages: typed later, never typed, an error instead of an answer, and one that was sent again in between. On the code before this change exactly the 1 new case fails, on what it checks; the 69 others of the changed test file pass. With the change, joined with main of 2026-12-27, all 70 pass, the ratchets 141 of 141, and altogether 67 test files with 1017 of 1020. The 3 others need a speech program that the test machine lacks, so they were skipped there. Types of the whole program are green, and all 58 lint steps passed. The case uses the real store in memory and stands in for the session.

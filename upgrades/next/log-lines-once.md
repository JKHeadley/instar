# Two repeated messages no longer fill the server log

<!-- bump: patch -->

## What Changed

Two messages in the server's error log were repeated without end. A call to another machine for shared conversations tries several addresses, and their reasons took turns, so every turn was written as a change. Each reason is now written at most once in 15 minutes. The message that identity recovery still waits for other machines is now written only when its reasons change.

## What to Tell Your User

Nothing changes for you. When something goes wrong, my log reaches further back.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One server's error log of 6.9 MB held 61,718 lines from 22 hours. About 28,000 were the first message (47 percent of the size), about 2,580 long ones the second (23 percent). New cases in `tests/unit/conversation-graph-pin-failure-throttle.test.ts` and `tests/unit/machine-self-assertion-production-wiring.test.ts` fail on the code before this change.

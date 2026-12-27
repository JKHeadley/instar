# A letter that waited gets its second try

## What Changed

Before: a letter that had waited for its receiver, was typed and was not read, was given up at once. After: the letter is now typed once more; if it is not read after that, the sender is told.

## What to Tell Your User

When one of my work sessions wakes another one with a message and the message gets lost during the start, it is now sent once more.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 2026-12-26 a letter that asked for work was typed into a conversation that had just been started for it. That session stopped two seconds later and a new one took its place without the letter. Five minutes later the letter was marked for its second try, and in the same quarter of a minute it was given up. Nobody was told. The receiver found the task only because the letter also stood in its list of open orders, and it looked the letter up itself. New case: one in tests/unit/delivered-means-read.test.ts (a letter that waited for its session before it was typed is typed once more). On the code before this change exactly the 1 new case fails, on what it checks; the 44 older cases of the same file pass. With the change, joined with main of 2026-12-27, all 45 pass, the ratchets with silent fallbacks and fixed waits 25 of 25, and altogether 21 test files with 504 of 505. The one other case is switched off in the repository. Types of the whole program are green, and all 58 lint steps passed. The case uses the real retry part and store with a stand-in for the session. No real session is stopped during its start.

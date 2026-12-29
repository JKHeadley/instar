# The line about a standstill names many short calls

## What Changed

When the server stands still for a second or more, its log now also names the short calls that together took the most time.

## What to Tell Your User

When your agent's server stands still for a moment, its own log can now say why even if many short steps were to blame. You see no difference by itself; it helps to find and repair the cause.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Read on the running server on 28 and 29 December 2026: in the three seconds after a message of the owner it stood still for 874 milliseconds on average, in any other three seconds of the same hour for 288, and at the first of these standstills no call was named. In the recorder's five-minute sums, calls under one millisecond made up about two fifths of all timed waiting, so they are included. The cost of the addition was measured on a call that does nothing: 18 billionths of a second more for each call (134 before, 152 after, middle of the twelve fastest of sixty rounds, three times each).

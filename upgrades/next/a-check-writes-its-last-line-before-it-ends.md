# A check writes its last line before it ends

## What Changed

One of the code checks no longer loses the end of its output when it is read slowly.

## What to Tell Your User

Nothing changes for you: this repairs one of the checks that look at the code before a new version is built.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One failed run on GitHub on 27 December 2026, the repeat passed. With a reader that starts two seconds late, 437 of 3,493 lines arrived before the repair and all of them after it.

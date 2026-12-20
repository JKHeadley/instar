# Nine Repeated Tests Removed or Made Cheaper

**Change class:** capability — ladder: not applicable: no config flag, repeated tests are removed or merged and no source file changes

## What this is

Every change to the agent is tested before it goes live, and each full round of tests takes many minutes. Some of those tests check the same thing twice.

We compared them line by line and found nine repeats. The slowest one ran our whole set of code-style checks a second time, which took 82 seconds.

## What changes

Four repeated files become one cheap test and two merged files. Five repeated cases go. Where a repeat held a check that the other test did not have, that check moves over first, in this same change.

## What stays the same

Every behaviour that was checked before is still checked. The agent itself does not change.

## What we have not measured

How much shorter a full round gets. It is less than the sum of the parts, because tests run side by side.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the two duplicate studies of 18 and 19 December and the pull requests that removed tests
- **Found:** none found for these nine; the studies name cases 5 to 9 as repeats
- **Differs:** this is the first change that acts on that list

## What to decide

No action is needed from the owner.

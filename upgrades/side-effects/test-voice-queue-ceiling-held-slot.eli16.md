# The Voice Queue Test No Longer Races the Clock

**Change class:** capability — ladder: not applicable: no config flag, the voice queue-ceiling unit test holds the provider slot until the test releases it

## What this is

One test checks that a voice note waiting too long in line is reported as timed out. Its pretend transcription service finished after a fixed fraction of a second, so on a slow test machine the line could empty before the second note arrived, and the test failed for no real reason.

## What changes

The pretend service now finishes only when the test tells it to, and the test first checks that the first note really holds the only place in line. What is being tested is the same.

This is carried, unchanged, from an earlier proposal (#4691) so it can go through the current short test path. The earlier proposal is left as it is.

## How to undo it

Revert the change.

## Seen before

- **Searched:** earlier fixes to this test.
- **Found:** 1f396ae5a, the first fix for this race.
- **Differs:** removes the remaining fixed delay.

## What to decide

No action is needed from the owner.

# A Restart Test Stops Depending on How Fast the Machine Is

**Change class:** capability — ladder: not applicable: no config flag, one test pins its fake clock before the first deferral stamp

## What this is

A test checks that a planned restart request gives up after waiting 15 minutes. It fakes the clock to jump ahead 15 minutes and 1 second. But it started its fake clock a moment too late, after the program had already noted the real time. On a busy machine that moment could exceed one second, and the test then failed for no real reason.

## What changes

The test starts its fake clock one line earlier, so the jump is always exactly 15 minutes and 1 second. The check itself is the same.

## How to undo it

Revert the change.

## Seen before

- **Searched:** this test's history.
- **Found:** earlier changes built the test.
- **Differs:** this fixes its timing.

## What to decide

No action is needed from the owner.

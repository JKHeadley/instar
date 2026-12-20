# A Lifeline Test No Longer Leaves Sleeping Programs Behind

**Change class:** capability — ladder: not applicable: no config flag, the lifeline lock identity unit test starts its foreign-shaped process as one idle node with no sleep child and checks no child outlives the test

## What this is

One test checks that the agent's lifeline lock never signals a process just because its command line mentions the lifeline. To make such a process, it starts a small shell that waits ten minutes. The shell starts its own waiting program, and at the end the test stopped only the shell. The waiting program stayed behind for ten minutes. Three were found on the rented Linux test server after a run. Leftovers like these hold up the test line's check that a run cleaned up after itself.

## What changes

The stand-in is now a single program that just waits, with the same words in its command line, so stopping it leaves nothing behind. At the end of each test, the test also fails if anything it started is still running. What the test checks is the same.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the same test file.
- **Found:** another helper there already uses a single waiting program.
- **Differs:** this helper now does too.

## What to decide

No action is needed from the owner.

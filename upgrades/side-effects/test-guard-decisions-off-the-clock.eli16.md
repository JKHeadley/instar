# The Command Guard's Tests No Longer Fail Because the Computer Is Busy

**Change class:** capability — ladder: not applicable: no config flag, two guard test files check the guard's decisions with its lookup time budget out of play

## What this is

The agent has a guard that reads every command before it runs. Before it lets a pull request be merged, it asks GitHub whether the checks passed. It gives itself four seconds in all for those questions, and refuses if time runs out. That is right for real use.

The guard's tests use a pretend GitHub that answers at once, and check one thing: does the guard allow or refuse the right commands? But the four seconds still count while the computer is busy with other work. On 20 December one test failed this way. The answer should have been "allowed", the guard ran out of time, and it refused. A check of almost 17,000 tests was lost to that one failure.

## What changes

Tests that check what the guard decides now run it with the time budget set far out of reach. The tests that check the time budget itself still use the guard exactly as we ship it. The guard does not change.

## How to undo it

Revert the change.

## Seen before

- **Searched:** tests that run the guard's merge check with a pretend GitHub.
- **Found:** two files; both are changed here.
- **Differs:** an earlier fix gave one time measurement more room. This one takes the clock out of the cases that do not measure time.

## What to decide

No action is needed from the owner.

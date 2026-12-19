# A Test's Practice Repository Stops Tidying Itself in the Background

**Change class:** capability — ladder: not applicable: no config flag, the change only turns off git auto-maintenance in one unit test fixture repo

## What this is

One test makes a small practice git repository, then copies it before each check. Right after a save, git starts a background tidy-up that briefly drops a lock file inside the repository. If the copy happens at that instant, the lock file vanishes mid-copy and the test fails.

## What changes

The practice repository now has background tidy-ups switched off, so nothing changes under the copy.

## Why it matters

This test has failed on its own four times, including once on a change that had nothing to do with it, which cost a landing.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the earlier fix for the same failure.
- **Found:** on 12 December a switch was added for every test, but one version of git ignores it.
- **Differs:** this setting lives in the repository itself, so every version of git reads it.

## What to decide

No action is needed from the owner.

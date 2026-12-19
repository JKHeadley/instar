# Every Practice Repository in the Tests Stops Tidying Itself in the Background

**Change class:** capability — ladder: not applicable: no config flag, the change only gives every test git repo a template that turns off git auto-maintenance

## What this is

Many tests make small practice git repositories. Right after a save, git starts a background tidy-up that briefly drops a lock file inside the repository. A test that copies or deletes the repository at that instant can fail. One test failed this way four times, once on an unrelated change.

## What changes

The test setup gives git a starting template for every new practice repository, with background tidy-ups switched off. Otherwise each new repository looks the same as before.

## Why it matters

It removes the cause for every test at once, instead of fixing one test at a time.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the earlier fix for the same failure.
- **Found:** on 12 December a switch was added for every test, but a cleanup step that runs after it erased it, so it never worked; one version of git also ignores it.
- **Differs:** the switch now comes after that cleanup, and a template is read by every version of git.

## What to decide

No action is needed from the owner.

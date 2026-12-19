# Practice Repositories in the Tests Stop Tidying Themselves in the Background

**Change class:** capability — ladder: not applicable: no config flag, the change only gives test git repos made with the default test template a setting that turns off git auto-maintenance

## What this is

Many tests make small practice git repositories. Right after a save, git starts a background tidy-up that briefly drops a lock file inside the repository. A test that copies or deletes the repository at that instant can fail. One test failed this way four times, once on an unrelated change.

## What changes

The test setup gives git a starting template for new practice repositories made the usual way, with background tidy-ups switched off. Otherwise each new repository looks the same as before.

## Why it matters

It removes the cause for the tests at once, instead of fixing one test at a time. A check that no stray git settings leak into the tests now also accepts these two settings, but only at the exact values the setup writes.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the earlier fix for the same failure.
- **Found:** on 12 December a switch was added for every test, but a cleanup step that runs after it erased it, so it never worked; one version of git also ignores it.
- **Differs:** the switch now comes after that cleanup, and a template is read by both versions of git tested.

## What to decide

No action is needed from the owner.

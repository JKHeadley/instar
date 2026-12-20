# The Migration Test Brings Its Own Claude Program

**Change class:** capability — ladder: not applicable: no config flag, the migrate --now test names its own stand-in for the Claude program

## What this is

When the agent updates itself, a migration step brings its files up to date. One test runs that step for real, in a temporary project, and checks that it finishes and writes the right files.

The step begins by loading the agent's settings. If it cannot find the Claude program on the computer, it stops there. Our own test machines have that program. GitHub's do not. So the test passes on ours and has failed on GitHub's since it was added on 13 December, which keeps the project's main page red and can hide a new failure behind an old one.

## What changes

The test now puts a tiny stand-in program in its temporary project and points the settings at it. It then checks the migration and no longer depends on what is installed on the computer.

## What stays the same

The migration itself, every expected result and the other tests in the file.

## How we will know it worked

Our machines cannot prove it, because they have the program anyway. The proof is GitHub's own result on main after this lands.

## How to undo it

Revert the change.

## Seen before

- **Searched:** this test's history and GitHub's results on main.
- **Found:** a change on 19 December that made the error message visible.
- **Differs:** this one removes the cause.

## What to decide

No action is needed from the owner.

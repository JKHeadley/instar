# Each Test Worker Writes Its Safety Log to Its Own File

**Change class:** capability — ladder: not applicable: no config flag, the change only points the test suite audit log at a per-worker temp folder

## What this is

When the code deletes or changes files, a safety layer writes a line to a log. In tests, every test worker wrote to the same log file in the project folder, all at the same time.

## What changes

Each test worker now gets its own log file in a temporary folder, which is removed when it finishes. The log stays on, so every test still sees the same behaviour.

## Why it matters

Many workers writing one file slow each other down, and the slowest group of tests decides how long every change waits to land.

## How to undo it

Revert the change.

## Seen before

- **Searched:** Earlier changes that gave each test worker its own file.
- **Found:** the same was done on 9 December for the file that counts running programs.
- **Differs:** this one is for speed, not to keep tests away from the live agent.

## What to decide

No action is needed from the owner.

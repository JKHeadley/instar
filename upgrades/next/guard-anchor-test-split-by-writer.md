# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Tests only. The dangerous-command guard's anchor test, the slowest unit test file (251 to 310 seconds in six timing reports), ran every case against all three guard writers in one file and one worker. It is now three files, one per writer (init, updated, template), so the writers can run in separate workers, each with its own temp folder. The case tables and the fixture are shared from one helper, every case and every real shell call is kept, and the checks that look across all writers run once. No guard or product code changes.

## What to Tell Your User

Nothing changes for you. One slow set of my safety tests now runs in three parts side by side, so my full test runs can finish sooner.

## Summary of New Capabilities

No new feature. Tests only.

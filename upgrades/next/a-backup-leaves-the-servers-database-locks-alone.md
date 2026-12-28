# A backup no longer takes away the locks on the databases the server has open

## What Changed

Backups copy open databases by a separate program, so the server keeps its locks on them.

## What to Tell Your User

A backup can no longer make your agent crash. Before, the hourly backup could leave a database unprotected, and the agent could stop for a moment or lose what it had just noted.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The crash report of 27 December 2026, 18:55:41 (bus error while SQLite read its shared-memory file). Three cases fail without the repair: the log is removed after a backup, on both ways of taking one, and the feedback store opens its own live file.

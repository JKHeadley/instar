# A backup now holds projects, promises, tasks and open notices

## What Changed

Your backups now also hold your projects, your agent’s promises, its task list and its open notices.

## What to Tell Your User

Nothing to do. After you restore a backup, restart the agent at once. The answer to the restore says so.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Four more files per backup. For a new agent this is a few kilobytes; it grows with the projects and promises an agent keeps. Two new cases, one line in an older one, and an older case that expected a backup without promises when nobody named them: it now expects them with their lines in every backup. All four fail without the change. A made-up agent with the four files is backed up, the backup is restored into an empty folder, and all four are back with their contents. A list of promises comes back with its number and with a new identity. The answer of a restore asks for the restart.

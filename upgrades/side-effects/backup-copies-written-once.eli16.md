# Backups Write Their Files Once

**Change class:** correction — corrects: observed: an hourly backup copies each database twice, and on a Mac Node's clone option wrote a 113 MiB file out in full nine times of nine — surface: an hourly backup copies its databases once, and on a Mac it tries a real clone for files of 8 MiB and more

## What this is

About once an hour the agent makes a backup of its own files. On our main Mac that is about 880 MB, and roughly half of it is databases.

Two things in the code make a backup write more than it needs. First, the databases were copied twice: once to a holding folder, then again into the backup. Second, the agent asked for a kind of instant copy that Macs can make, where the new file shares the old one's data until one of them changes. The tool it asked does not support that on a Mac. It made a full copy and gave no warning.

The first database copy also happens on the server's main thread. The server can do nothing else while it runs, which was accepted because the copy was believed to be instant.

## What changes

The databases are copied once and then moved into the backup. On a Mac, large files are copied with the system's own tool, which does make the instant kind. If that tool fails, the old full copy is used.

## What stays the same

A backup holds the same files as before, and restoring one works as before. On Linux the copy works as it did; only the second database copy goes away.

## What we have not measured

A real backup with this change. The numbers above come from a backup made without it.

## How to undo it

Revert the change. Old and new backups both still restore.

## Seen before

- **Searched:** the history of BackupManager.ts and backupSnapshotJob.ts, and every use of `COPYFILE_FICLONE` and of `cp -c` in src, scripts and tests
- **Found:** 2026-11-13, `backup-snapshot-off-main-thread`: the copy moved to a worker, and the database staging stayed on the main thread because a clone "is a few metadata operations" on APFS
- **Differs:** that record relied on Node's clone option, which writes a full copy on macOS; this change uses a copy that really clones there, and stops making the second copy

## What to decide

No action is needed from the owner.

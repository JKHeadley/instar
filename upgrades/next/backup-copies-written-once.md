# Backups write their files once

<!-- bump: patch -->

## What Changed

The hourly backup first takes a copy of every database on the server's main thread, then a worker builds the backup from those copies. Two things made that expensive on a Mac.

- The worker copied the database copies a second time. It now moves them into the backup, because they exist only for that backup and sit in the same folder. It moves nothing but a plain file in a real holding folder, so a live file can never be moved away.
- Node's clone option (`COPYFILE_FICLONE`) writes a full copy on macOS and says nothing. A new helper, `src/core/cloneLargeFile.ts`, uses the system's `cp -c` there for files of 8 MiB and more. If that fails, or on another system, Node's copy is used as before.

The files in a backup, its manifest and how it is restored do not change.

## What to Tell Your User

Nothing changes that you will see. On a Mac, backups should write less to the disk; by how much has not been measured on a whole backup.

## Summary of New Capabilities

None. Backups behave as before.

## Evidence

Studio, 2026-12-20. The newest hourly backup held 6,406 files and 883 MB, of which 446 MB was databases; the code copied those twice. The last six backups were about 75 minutes apart. With a 113 MiB file, nine of nine copies through Node's clone option wrote 121 to 129 MiB, and nine of nine `cp -c` copies wrote about nothing.

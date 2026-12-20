# Side-Effects Review — Group: backups write their files once

**Version / slug:** `group-backup-copies-written-once`

**Change class:** correction — corrects: observed: an hourly backup copies each database twice, and on a Mac Node's clone option wrote a 113 MiB file out in full nine times of nine — surface: an hourly backup copies its databases once, and on a Mac it tries a real clone for files of 8 MiB and more

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| src/core/BackupManager.ts, src/core/cloneLargeFile.ts and their tests | backup-copies-written-once.md | the direct importers through Turns; receipt named in the description |

## Decision points
- **Base:** main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; no new controller, loop or timer.

## Signal vs authority
No authority added.

## Multi-machine posture
Machine-local by design: each machine backs up its own files, as before.

## Rollback cost
Revert the commit. Backups made with either version restore with the other.

## Seen before

- **Searched:** the history of BackupManager.ts and backupSnapshotJob.ts, and every use of `COPYFILE_FICLONE` and of `cp -c` in src, scripts and tests
- **Found:** 2026-11-13, `backup-snapshot-off-main-thread`: the copy moved to a worker, and the database staging stayed on the main thread because a clone "is a few metadata operations" on APFS
- **Differs:** that record relied on Node's clone option, which writes a full copy on macOS; this change uses a copy that really clones there, and stops making the second copy

## Second-pass review

**Reviewer:** Ladder Operations (non-author)

Ladder Operations is asked to read this carrier on 2026-12-20. Its answer is named in the pull request's description.

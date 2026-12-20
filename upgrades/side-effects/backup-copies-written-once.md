# Side-Effects Review — backups write their files once

**Version / slug:** `backup-copies-written-once`
**Date:** 2026-12-20
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: an hourly backup copies each database twice, and on a Mac Node's clone option wrote a 113 MiB file out in full nine times of nine — surface: an hourly backup copies its databases once, and on a Mac it tries a real clone for files of 8 MiB and more
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: a revert undoes it, there is no new setting, and no stored data changes shape. Two source files (one new), two test files (one new).

- `BackupManager`: a staged database copy is moved into the snapshot with a rename. Before, it was copied and the original then deleted.
- `cloneLargeFile.ts`: on macOS, a file of 8 MiB or more is copied with `/bin/cp -c`, a real clone on APFS. On any failure, for smaller files and on other systems, Node's copy runs as before. It is used for staging and for the other files of a snapshot.

**Measured:** only the copy of one 113 MiB file (see the release note). **Not measured:** how much a real backup writes or how long it takes, before or after this change.

## Decision-point inventory

None added or changed. Every deny layer runs where it ran before: at staging, and again before a staged copy is used.

## 1. Over-block

A staged copy is moved only when it is a plain file with no other name, directly inside a real staging folder under the real backups folder. Anything else fails the snapshot. Staging itself never produces anything else.

## 2. Under-block

- **A live file moved away.** A rename takes the file from where it was, which a copy never did. A link in place of the staged file or of its folder could lead to a live file, so both are refused before the rename. Tests swap in a link, a second name and a linked folder, and check that the live file stays.
- **One use.** A staged set serves one snapshot. Its only production caller, `runBackupSnapshotJob`, uses it once and then removes the folder.
- **Two entries naming one file.** The second finds it already moved in and adds nothing. Before, the file was copied twice and listed twice.

## 3. Level-of-abstraction fit

The helper is a leaf module. The retained Claude program and the media store use the same Node option; they are separate and unchanged.

## 4. Signal vs authority compliance

No gate, filter or block changes.

## 5. Interactions

- **The moment of the copy.** Staging still runs without giving up the thread, so nothing in this process writes between a database and its log. `cp` is started synchronously through `withSyncOp`, which tells the supervisor the thread is blocked on purpose.
- **Main-thread time.** One short process per database of 8 MiB and more: three on the Studio. The 5-second limit is per file, so it adds up across files, and the full copy that follows a failure has no limit, as before. The worst case is therefore today's copy plus 5 seconds for each such file.
- **A file that goes away.** The size check throws ENOENT as the copy did, so the file is counted as gone. If it goes away during `cp`, Node's copy then reports ENOENT and the snapshot holds no part of it.
- **A half-written clone.** `cp` writes under a name of its own in the same folder, and the file gets its real name only when `cp` succeeded. After a failure that file is removed and Node's copy runs. If the removal fails, the snapshot fails.
- **File mode.** A clone keeps the source's mode. A test holds this for an owner-only file.
- **File times.** A clone keeps the source's modification time; Node's copy set the current time. Pruning and sweeping read the manifest and folder times, not these.
- **A failed snapshot.** Copies already moved in are removed with the failed snapshot. The next backup stages its own.
- **Restore** is unchanged: it copies out of the snapshot.

## 6. External surfaces

None. Same layout, manifest and integrity hash.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: each machine backs up its own files, as before.

## Self-action

unbounded-self-action: none; no new controller, loop or timer.

## 8. Rollback cost

Revert the commit. Backups made with either version restore with the other.

## Seen before

- **Searched:** the history of BackupManager.ts and backupSnapshotJob.ts, and every use of `COPYFILE_FICLONE` and of `cp -c` in src, scripts and tests
- **Found:** 2026-11-13, `backup-snapshot-off-main-thread`: the copy moved to a worker, and the database staging stayed on the main thread because a clone "is a few metadata operations" on APFS
- **Differs:** that record relied on Node's clone option, which writes a full copy on macOS; this change uses a copy that really clones there, and stops making the second copy

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.

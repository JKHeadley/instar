# Side-Effects Review — A backup no longer takes away the locks on the databases the server has open

**Version / slug:** `group-a-backup-leaves-the-servers-database-locks-alone`

**Change class:** correction — corrects: observed: on 27 December 2026 at 18:55:41 the server crashed with a bus error while another program read its database, after an hourly backup had dropped the lock that protects it — surface: agent server, hourly backup

## Three questions

1. **Harm removed, and how often:** the server crashes, or loses what it writes next. On 27 December 2026 at 18:55:41 it died with a bus error and was gone for 45 seconds. The hourly backup copies four open databases inside the server, 24 times a day, and each copy drops the locks on them.
2. **Smallest change:** the copy of a database file is made by the system's own copy program instead of inside the server. The feedback store, which read its open file for a checksum before each backup, reads a copy.
3. **Left out on purpose:** the unused shared-memory file stays in the backup, so its form does not change. Two one-time reads at a restore use the same new function.

## What is known and what is inferred

- Known, a rule of macOS and Linux: when a program closes any handle of its own on a file, all its locks on that file are gone, also those that SQLite holds through another handle.
- Known by trial on a throwaway database: after a backup by the old code, a program that opened and closed the file removed the log under the open connection, and one of two rows was lost to others. With the new code the log stayed and both rows were there.
- Known by trial: after the old checksum read, SQLite 3.51 on a Mac was allowed to change the file's format under the open connection, and the next row was lost to others. SQLite 3.53 refuses that.
- Not reproduced on purpose: the bus error itself. The crash report names the shared-memory file of a database, and a trial showed that its lock is gone after the old copy.

## What changes

- `src/core/cloneLargeFile.ts`: `copyDatabaseFile` copies by a separate program, whatever the size, and fails instead of copying inside the process. `readDatabaseFile` reads through such a copy.
- `src/core/BackupManager.ts`: both ways of taking a backup use it for database files.
- `src/feedback-factory/drain/FeedbackDrainStore.ts`: the three checksum reads use it.

## 1. Over-block

None.

## 2. Under-block

Another part that opens a live database file as a plain file would still drop its locks. A search of src/ found two more, both in the shared conversation graph: it syncs a new database once, right after creating it (`GraphCustodyBootstrap.ts`), and the database of an old role once, when that role is cleared out (`GraphCustodyRetiredRoles.ts`). Both are left alone, because they happen once and nobody is working in the file.

## 3. Level-of-abstraction fit

At the copy itself, the one place both ways of taking a backup pass through.

## 4. Signal vs authority compliance

No permission is touched.

## 4b. Judgment-point check

None.

## 5. Interactions

The copy still holds the server until it is done, on purpose: nothing may be written between the copy of a database and that of its log. It starts one short program for each database file, up to about a dozen an hour. In a trial the copies of three files took 20 thousandths of a second instead of 5. A copy that hangs is given up after 60 seconds, and the backup is reported as failed; until now there was no limit.

## 6. External surfaces

None.

## 6b. Operator-surface quality

Nothing to do and nothing to set. Backups look and restore as before.

## 6c. Delight the user

The agent no longer goes away after a backup.

## Self-action
none new. The hourly backup runs as often as before.

## Simplest robust route
simplestRobustRoute: Required outcome: a backup never weakens the running server. Backing up less often is out: it would only make the crash rarer. Failure prevented: a crash or a lost write after a backup. Guard: tests open a real database, take a backup, let another program read, and hold that the log and its row are still there.

## 7. Multi-machine posture
machine-local BY DESIGN: Each machine backs up its own files. Reason: machine-local by nature, since a lock belongs to one program on one machine. On Windows a lock belongs to the handle, so nothing changes there.

## Team posture
Who may see: unchanged. Who may act: unchanged.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** every place in src/ that copies, reads or opens a database file as a plain file
- **Found:** a function that already copies large files by the system's program on a Mac, to save disk writes
- **Differs:** it copied files under 8 MiB inside the server, and fell back to that when the program failed.

## Constitution check

One run on 27 December 2026, completed, 3 notes. One was a real fault and is repaired with a test: when the copy program itself could not be started, the backup would have taken the database for one that went away and left it out without a word; it now fails. The limit for one copy was raised from 15 to 60 seconds, because the old copy had none and a slow disk must not lose its backup; the limit only ends a copy that hangs. The third note is right and stays: the server waits for the copy, as it did before, so that nothing is written between a database and its log. The corrected text was not checked again.

## Second-pass review

**Reviewer:** No Security Stalls, 27 December 2026, on the final head 7fc4726c: VERDICT: PASS. The code was read, not run. A copy that fails is an error and never made inside the server instead; a source that really went away still counts as gone; Windows stays as it was.

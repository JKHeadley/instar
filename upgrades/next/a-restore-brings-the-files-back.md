# Restoring the oldest backup brings its files back

## What Changed

Restoring your oldest backup now really brings its files back. Before, the backup could be removed while it was being restored, and the restore still said that it had worked. A backup with a missing file is now refused before anything is changed, so it can no longer be restored in part; its other files still lie in its folder.

## What to Tell Your User

If you restored an old backup before and it seemed to change nothing, try it again.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Tried with made-up files. State before: no error, the memory still held the newest text and the backup was gone. With the change: the old text is back; with one file missing the restore refuses, writes nothing and leaves the mark of the last restore as it was. Two cases. One makes more backups than the limit allows, restores the oldest and reads the old text back. The other removes one file from a backup: the restore refuses with its name, the present files are unchanged, no safety backup is made and no mark is written. On the state before, both fail.

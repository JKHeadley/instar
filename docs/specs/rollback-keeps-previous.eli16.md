# Going back a version using the copy already on the machine: plain-English overview

## What this is about

When an Instar agent updates itself, it keeps the version it had before as a backup copy
in a folder beside the running one. If the new version misbehaves, a "rollback" goes back
to the older version.

## What was wrong

A rollback started by deleting that backup folder and then downloaded the older version
again. But the backup is usually exactly the version being restored, and often the only
copy on the machine. So the rollback threw away a good copy, and if the download failed,
the agent was stuck on the version it was trying to leave.

## What changes

- A rollback now checks the backup copy first, with the same checks a fresh download must
  pass. If it is good, the agent switches straight to it, with no download. If it is not
  good, the agent downloads the older version, and only deletes the backup once the
  download has passed its checks. Updates work the same way: a leftover backup is removed
  only once the new version is ready, so a failed download never costs the backup.
- Anyone looking after a backup can put a small note file beside the folder that says "this
  copy is being kept". While that note exists, the agent will not update or roll back on
  that machine, because either would move or delete the folder. It says why, and names who
  is keeping it. The note sits next to the folder, not inside it, so the folder's contents
  stay exactly as they were.
- If the note is damaged, or names a different version from the folder, the folder is
  still kept and the agent reports the mismatch.

## Keeps the copy after a successful update

Before, a successful update deleted the backup of the version it replaced, while still
writing down that version as the one to go back to. So after a bad update there was no copy
on the machine to go back to, and going back needed a download. If the download failed, or
the bad version kept crashing, the machine was stuck. Now the update keeps that backup.
Going back after a bad update uses it straight away, with no download. The next update
replaces it with the version it replaces, so there is only ever one backup. The cost is
disk space for one extra copy of Instar on each machine.

## What does not change

Leftover half-deleted backups and backups of unrelated versions are still cleaned up,
just at the last step instead of the first. If
the running copy is missing entirely, the agent still restores the backup so it can start.

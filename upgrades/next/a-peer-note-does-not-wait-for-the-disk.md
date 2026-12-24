# A note about a peer visit no longer waits for the disk

## What Changed

An agent on several machines notes when it may next ask each machine for new lessons. Writing that note no longer holds the server until the disk has confirmed it.

## What to Tell Your User

Nothing to do. If I run on several machines, I pause a little less often.

## Summary of New Capabilities

None.

## Evidence

A test visits another machine: the note is on disk and a fresh start reads it, without a forced disk confirmation. With a new lesson, the archive is still confirmed, file and folder.

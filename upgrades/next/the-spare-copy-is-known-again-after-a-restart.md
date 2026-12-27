# The server knows its own spare copy again after a restart of the computer

## What Changed

After a restart of the computer the server recognises the spare copy it made itself, and retires it when a newer one is ready.

## What to Tell Your User

Nothing to do. A spare copy that was already left behind before this change stays where it is.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On one Mac the disk number before and after a restart was compared: it had changed, and the folder number was the same. Four cases fail on the state before: a copy whose stored disk number differs is recognised and later retired; the count of attempts stays the same when only the disk number changes; a half-made copy from an interrupted pass is removed by the next one; and an interrupted retirement is finished. The cases that keep a foreign or changed folder in place pass as before.

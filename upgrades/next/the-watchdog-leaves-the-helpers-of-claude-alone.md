# The watchdog leaves the helpers of Claude alone

## What Changed

The watchdog ended small helper programs of Claude, such as the connection to a mailbox, because they wait quietly. It now leaves them running.

## What to Tell Your User

Nothing to do. A helper that was already ended comes back with the next conversation.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Three helpers lost in one conversation on 19 December between 03:32 and 07:02 (UTC), and one language helper on 25 December at 05:54 (UTC). The tests give the watchdog the reported programs, old enough to count as stuck: none is ended. A stuck command beside or below them is still ended, and so is a command that only mentions such a name.

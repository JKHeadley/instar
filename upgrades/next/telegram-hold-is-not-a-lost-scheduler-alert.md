# A delayed alert no longer prompts a second copy

## What Changed

The scheduler now records a warning that the outbox will send later. It does the same if the service accepted the warning but the receipt could not be saved.

## What to Tell Your User

You do not need to change your notification settings. If the job keeps failing, you can still get a later reminder.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The report of 12 December described a delayed warning followed by another copy from the scheduler. The scheduler-round cases use synthetic senders. Two cases fail without the change: the original retried hold and the accepted-unrecorded outcome. Held errors without an operation or with a non-retried reason remain controls that retry after the existing backoff. Ordinary errors keep their current behavior.

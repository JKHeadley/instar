<!-- bump: patch -->

## What Changed

Compaction recovery reads the pending file for the affected session. The delivery compatibility projector uses file metadata to tell which tombstones need to be reread after the pending-inject directory changes.

## What to Tell Your User

On busy installations, compaction recovery and message delivery do less repeated file work. Pending messages and delivery records still use the same recovery and rollback rules.

## Summary of New Capabilities

This correction reduces repeated disk reads during existing compaction recovery and delivery checks.

## Evidence

The focused Mini run passed 57 tests. In a separate 2,800-tombstone fixture, the median changed-directory pass took 10.50 ms compared with 38.23 ms on the signed build.

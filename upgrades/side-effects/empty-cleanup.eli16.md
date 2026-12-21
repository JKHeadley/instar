# Keep automatic cleanup available when there is nothing to remove

**Change class:** correction — corrects: observed: two empty Studio cleanup plans caused a pause that persisted through a critical reading — surface: src/monitoring/DiskSteward.ts, src/monitoring/diskSteward/pruneRunner.ts, src/monitoring/diskStewardMain.ts

## What this is

Automatic cleanup pauses after three attempts that recover too little space. A check can also find that every cache is already small enough.

## What changes

An empty check now leaves the earlier count alone. A scan that cannot read a cache still follows the failure rule. If disk space becomes critical while cleanup is paused, cleanup can try clearing the npm package cache once more during that warning. This includes an existing critical warning. A busy cache stays protected. The extra attempt leaves the three other categories alone.

## How to undo it

Revert this change in a normal release. Older versions ignore the new record of the extra attempt. A rollback cannot restore deleted files.

## Seen before

Two empty checks pushed a machine from one failure to three.

## What to decide

Allow one extra attempt in a critical warning and exclude checks that found nothing to remove.

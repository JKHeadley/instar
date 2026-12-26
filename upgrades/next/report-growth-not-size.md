# The state check no longer calls expected large files a fault

## What Changed

init.ts now exports the shared state-bloat and issue-action text. PostUpdateMigrator replaces the two old stock fragments only when they remain unchanged, preserves other edits, and repairs a half-completed migration.

## What to Tell Your User

You do not need to prune a large archive, database, cache, binary or model just because it is large. The state check now asks for evidence that a file is growing without a limit.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The first report was received on 24 December 2026 and the second on 25 December 2026. They describe expected large archives, live stores, caches, binaries and a model being flagged by size alone. Four cases, and all four fail without the change: a new installation gets the new text in both places; and an installed copy with the old text is corrected in three forms, one with the older Telegram section, one with the present one, and one whose owner changed another section, which keeps that edit. Each of the three also checks that a copy whose size text the owner edited stays as it is, that a second run changes nothing, and that a copy left behind by an interrupted run is finished on the next one.

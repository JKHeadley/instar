<!-- bump: patch -->
## What Changed
The retired mentor setting `mentor.dailySpendCapUsd` kept coming back. The update migration removed it, but the shipped config defaults still listed it at 0.5, so the next update's add-missing defaults pass restored it, and the migration's done-marker stopped it from being removed again.

Now:
- the default is removed from `src/config/ConfigDefaults.ts`, so the defaults pass no longer adds it;
- the retirement migration's marker moves from `mentor-dailySpendCapUsd-retire-v1` to `-v2`, so existing agents get one more sweep that removes the restored copy.

No code reads this setting; every other mentor default is unchanged.

## What to Tell Your User
An old mentor spending-cap setting that never did anything kept reappearing in my settings file after updates. It is now removed for good. Nothing changes in how I work, and you do not need to do anything.

## Summary of New Capabilities
No new capability.

## Evidence
Unit tests in `tests/unit/PostUpdateMigrator-mentor-retire.test.ts` run the retirement followed by the real migration defaults pass twice and check the field stays absent while the other mentor defaults are still added, and check that an agent already carrying the v1 marker and the restored 0.5 is swept once by v2 and then left alone.

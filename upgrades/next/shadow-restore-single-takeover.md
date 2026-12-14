<!-- bump: patch -->

## What Changed

The helper that restores a missing shadow install could, rarely, let two restores run at once when several started together after a crash. Now only one restore at a time may take over a lock left by a crashed run.

## What to Tell Your User

Nothing changes for you. A rare case where an automatic repair could run twice at once is fixed.

## Summary of New Capabilities

None.

## Evidence

src/templates/scripts/instar-shadow-restore.mjs (lock takeover) and tests/unit/shadow-restore-helper.test.ts (six-racer test plus two new cases).

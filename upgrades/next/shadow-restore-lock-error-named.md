<!-- bump: patch -->

## What Changed

When the helper that restores a missing shadow install cannot take its lock because of a disk or permission error, its refusal now names that error instead of saying another restore is running. A busy lock keeps its old message, and the refusal itself is unchanged. Restoring from a local copy also works again on Node 26.10, which refused the old folder copy.

## What to Tell Your User

Nothing changes for you. If an automatic repair is ever refused, the log now says the real reason.

## Summary of New Capabilities

None.

## Evidence

src/templates/scripts/instar-shadow-restore.mjs (refusal message) and tests/unit/shadow-restore-helper.test.ts (a read-only state folder is refused by its error code).

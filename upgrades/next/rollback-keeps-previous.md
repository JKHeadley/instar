<!-- bump: patch -->

## What Changed

A rollback used to start by deleting the previous-install folder and reinstalling from the registry, even when that folder was a working copy of the very version being restored and the only one on the machine. A rollback now validates that local copy with the same checks a fresh install must pass and switches to it directly, with no download; if the copy fails validation, it reinstalls from the registry and removes the copy only after the reinstall has passed its checks. Updates likewise remove a leftover previous install only after the new version has passed its checks, so an update or rollback that cannot download keeps the previous install. A previous install can also be placed under custody with a record beside its folder (shadow-install.previous.custody.json): while that record exists, updates and rollbacks refuse before changing anything, and a record that is unreadable or names a different version is reported.

## What to Tell Your User

Nothing changes in normal use. If your agent ever needs to go back to an older version, it now uses the copy it already has instead of throwing it away and downloading it again, so going back works even when the download does not.

## Summary of New Capabilities

Rollbacks restore from the local copy of the target version when it is valid. A previous install can be held under custody with a record beside its folder.

## Evidence

tests/unit/UpdateChecker.test.ts covers a rollback from a valid local copy (no registry call), from an invalid one (registry fallback, with the copy kept when the registry is down), an update that cannot download keeping a runnable leftover, with a copy of another version, and with a custody record; updates refuse before any registry call while a custody record exists, including with no active install; unreadable, mismatched and matching records. Recorded by the Chief of Staff during the Mini custody review on 2026-12-08.

# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

If the newly installed package's migration process fails, the updater reports the failure and leaves migration to the installed package at startup. The updater no longer runs migration code from the previous process.

## What to Tell Your User

If an update reports deferred migration, the installed version will attempt it at startup. Installations still running an earlier updater need a separately verified transition to avoid its legacy fallback.

## Summary of New Capabilities

Update recovery uses the installed version’s migration and reports when it is deferred.

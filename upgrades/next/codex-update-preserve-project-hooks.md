# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The post-update migration leaves the Codex project's hook registration file and trust state alone while refreshing Instar's built-in hook scripts. This preserves custom commands that share a group with Instar commands, including their formatting and position.

## What to Tell Your User

Updates preserve existing Codex hook registrations. If a Codex project has no registrations, the updater leaves the file absent. Fresh setup continues to register hooks.

## Summary of New Capabilities

Existing Codex projects keep their hook registrations when the updated migrator runs.

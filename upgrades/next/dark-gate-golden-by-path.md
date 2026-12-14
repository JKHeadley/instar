# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Tests only. The dark-default lint test checked its hand-written list of dark config defaults by line number in ConfigDefaults, so any block inserted above them broke it, even one that adds no dark default. Today that turned a joint test run red and cost a group landing. The list is now dotted paths in source order. Each reported line is still checked against the file itself, so it must hold a real `enabled: false`. A new test proves that a block inserted near the top leaves the check passing, while a new dark default inserted the same way still fails it by name. No product code changes.

## What to Tell Your User

Nothing changes for you. One of my checks no longer breaks when a harmless setting is added above it, so fewer of my test runs fail for no real reason.

## Summary of New Capabilities

No new feature. Tests only.

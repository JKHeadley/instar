<!-- bump: patch -->

## What Changed

Automatic disk cleanup keeps its previous failure count when a check finds nothing to remove.

## What to Tell Your User

An empty cleanup check used to bring automatic cleanup closer to pausing. Future empty checks leave the count alone. If space is critical, a paused cleanup can try clearing the npm package cache once more during that warning, even if the pause began before this update.

## Summary of New Capabilities

The correction preserves the existing safeguards for busy caches and the list of files eligible for removal.

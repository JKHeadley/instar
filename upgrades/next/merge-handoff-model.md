<!-- bump: patch -->

## What Changed

The self-check that counts how often the merge line can call the merge watcher now includes every way a pass is offered again: read retries, a merger that was not ready, and the single re-offer after main moved. Nothing the agent does at runtime changes.

## What to Tell Your User

Nothing changes for you. An internal safety check about how often the agent may ask to merge a change now matches what the agent actually does.

## Summary of New Capabilities

None; an internal test model now matches the merge hand-off's real retry limits.

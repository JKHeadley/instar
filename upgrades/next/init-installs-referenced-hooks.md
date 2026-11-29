<!-- bump: patch -->

## What Changed

A brand-new agent now gets all four of the hook files that its own settings point at. Before this, a fresh setup wrote the settings but left out the pull-request lease guard, the doorway scan guard and the two scope-coherence hooks. Each tool call and each stop then logged a "module not found" error until the agent's first update. Existing agents are not affected, because the update already installs these files.

## What to Tell Your User

If you set up a new agent, it no longer shows repeated "module not found" errors from missing safety hooks. You don't need to do anything.

## Summary of New Capabilities

A fresh setup installs every hook file its settings reference, and a test now checks this.

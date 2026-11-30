<!-- bump: patch -->

## What Changed

A brand-new agent now gets nine safety and bookkeeping hooks from its very first message, instead of only after its first update. Setup used to leave out the stop-gate router, the two follow-through observers that look at the agent's final answers, the organization-rules check, the package-legitimacy check, the skill-usage and model-tier signals, and the working-set recorder, even though the update step adds all of them to existing agents. Setup and the update step now read these hooks from one shared list, setup also installs the four hook scripts it had been leaving out, and a test requires that a fresh setup and an updated one match for every kind of hook. Existing agents already have these entries; their update output is unchanged.

## What to Tell Your User

If you set up a new agent, it now has the same guard hooks as an updated one from the start. You don't need to do anything.

## Summary of New Capabilities

Setup registers every hook the update step does, from one shared list, installs the scripts those hooks need, and a test locks fresh setup and update together with no known gaps.

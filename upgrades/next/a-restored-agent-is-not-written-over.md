# A restored agent is not written over by a new one

## What Changed

If you restore an agent from GitHub, the wizard now makes the missing settings and leaves the identity, memory, jobs and people alone. Creating a new agent with the name of a restored one is refused, and nothing is changed.

## What to Tell Your User

Nothing to do. If the command says that settings are missing, it also names the command that adds them.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A made-up agent with the real ignore rules, committed and cloned on 25 December 2026, without a network. In the clone: identity, memory notes, jobs, people. Not in it: config.json, the state folder, the secrets. The step that changes config.json ends with "no such file". No real restore was made. The commands themselves run in the tests, in a made-up home. Nine new cases. Six fail without the change: a new agent over a restored one is refused and seven files stay byte for byte; the installer calls the name taken; three cases on the restore text; and an installer that stopped early starts again and keeps every file. Three pass before and after: "init --dir" adds settings with a key and keeps the seven files, settings that are there are refused as before, and an empty folder still becomes a new agent.

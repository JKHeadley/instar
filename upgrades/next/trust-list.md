<!-- bump: patch -->
## What Changed

Treat only the exact Threadline trust tool with the action list as a read.

## What to Tell Your User

Agents can check the list of contacts and their trust levels without asking you to accept approval messages. Listing contacts cannot grant or remove access.

## Summary of New Capabilities

Grant, revoke, other actions and the approval chat stay unchanged.

## Evidence

46 focused tests passed. Exempting the tool by name alone would also exempt changes to trust. The test checks grant, revoke, unknown, missing and differently spelled actions.

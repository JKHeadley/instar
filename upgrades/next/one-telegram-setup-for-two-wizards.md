# One Telegram setup for the Codex and the Gemini wizard

## What Changed

The Codex and the Gemini setup wizard use one shared Telegram setup. Nothing a person sees or types is different.

## What to Tell Your User

Nothing to do. Setting up Telegram works as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Every removed line of both copies was found again in the shared file, apart from comments and two signatures. Eighteen comparisons of the old and the new setup, with invented input and no network, gave the same result. The two changed tests read the shared file and check that both wizards call it. One existing test of the narrative of the Gemini wizard starts the installed program and runs only on request, so it did not run here. There is no failing run before the change, because nothing was broken; the existing tests stay green.

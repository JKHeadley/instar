<!-- bump: patch -->
## What Changed
The session watchdog (the monitor that frees sessions stuck on a command) could be switched off with the agent's own token through its direct switch, even though the same change made through the settings already needed the owner's approval. The direct switch now answers the same way the settings do: turning the watchdog off with the token alone is refused with "operator-approval-required", and the answer carries the exact request the agent sends to ask the owner. On the owner's yes the setting is written and holds from the next restart. Turning the watchdog on still applies at once, because making things safer never needs a person.

Change class: correction

## What to Tell Your User
Your agent can no longer switch off the monitor that frees stuck sessions by itself. If it ever needs to, you get one approval card, the same as for any other protection it wants to turn off. Nothing else changes and you do not need to do anything.

## Summary of New Capabilities
No new capability. The existing approval for turning a protection off now also covers the watchdog's direct switch.

## Evidence
Before: POST /watchdog/toggle with {"enabled": false} switched the watchdog off on the bearer token alone, while PATCH /config with monitoring.watchdog.enabled=false answered 403 operator-approval-required. A new integration test drives the real route: a token-only switch-off answers 403 operator-approval-required and the watchdog stays on; the returned change is accepted by the existing trust request parser and counted as a guard turned off by the existing guard-off check; switching on answers 200 at once.

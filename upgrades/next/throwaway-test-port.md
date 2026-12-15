<!-- bump: patch -->
## What Changed

The throwaway agent lifecycle test chooses an available local port for each temporary agent. Independent runs no longer deliberately check the same fixed number.

## What to Tell Your User

This affects development checks only. No action is needed.

## Summary of New Capabilities

The test checks that the exact port assigned to the expired agent is available after the startup command exits.

## Evidence

The lifecycle test still checks the expiry message, marker, second startup, job refusal and startup wiring. An isolated loopback check confirmed that the probe rejects a port held by another listener.

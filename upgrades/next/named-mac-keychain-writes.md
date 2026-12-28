# Check the Mac keychain before changing a saved entry

## What Changed

Instar checks which Mac keychain will receive a change and stops if it cannot establish the destination.

## What to Tell Your User

If a save stops, check that your usual keychain is available before trying again.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: compare password requests during unattended saves over the next two days. The aim is zero prompts for an absent destination. Simulated commands cover absent and unreadable destinations, refused saves, confirmation failures, staging cleanup and playbook recovery. The new Mac location helper is outside the delivery canary because it has no message delivery or lifecycle logic. The certified code is unchanged.

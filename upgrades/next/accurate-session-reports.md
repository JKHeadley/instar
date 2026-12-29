# Accurate session and device check reports

## What Changed

The list reads the same device setting as the server. The watchdog announces closure only after it actually terminates the session.

## What to Tell Your User

When the watchdog leaves a session open, it no longer tells you it closed it. The guard list also shows when the device limit check is active.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The guard snapshot covers the default on development agents, the default elsewhere and explicit choices. The notification tests distinguish termination, protection and a session that has already ended. A test still requires a notice for an actual termination. A protected session and one that already ended produce none.

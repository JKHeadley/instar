# Temporary servers leave the private phone address free

## What Changed

Check the existing trial record before setting up Tailscale Serve. An agent marked temporary without --keep reads the configuration and leaves it unchanged.

## What to Tell Your User

No action is needed for new trials. This change does not repair an address left behind by an earlier trial.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 31 December 2026 a trial ended after thirteen minutes. Its address still led to the stopped server. The tests observe the commands requested without changing a real network. The unit check records the commands for a free port. The startup checks exercise both a loaded trial record and one added on disk after configuration loaded. The kept agent is a control that can still set up the address.

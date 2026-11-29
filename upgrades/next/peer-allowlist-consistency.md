<!-- bump: patch -->

## What Changed

Six features that talk to your other machines now accept the extra trusted https addresses you set for your machines, as most of the others already did. Before, if one of your machines could only be reached through such an address, these six refused it: job coverage across machines, copying jobs between machines, the attribution trace asking other machines, job triage across the pool, machine care across the pool, and remote desktop. They still only talk to machines in your own machine registry, and an agent with no extra addresses set sees no change.

## What to Tell Your User

If one of your machines is only reachable through an address you added yourself, job coverage, job copying, the attribution trace, job triage, machine care and remote desktop can now reach it too. Nothing changes otherwise.

## Summary of New Capabilities

None. Six existing callers now pass the existing multiMachine.peerUrlAllowlist setting to the existing credential check.

## Evidence

On 2026-11-29 the M5 advertised a Tailscale https address through MagicDNS as its only route the credential check could accept, and only callers that pass multiMachine.peerUrlAllowlist could use it. New tests: each of the six admits an operator-allowed https peer and still refuses the same peer without the list, and a wiring test checks every production construction site. 92 of 92 tests pass across the new file and the existing files for each module.

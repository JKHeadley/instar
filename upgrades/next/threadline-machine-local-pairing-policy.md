<!-- bump: patch -->
## What Changed
A machine can carry a host-owned local policy (in `.instar/machine/`) that says it must not hold Threadline pairing authority, and separately that it must not open the relay. On an enrolled machine every path that could raise pairing trust is refused with `403 machine-pairing-policy-refuses`: the pairing routes and MCP tools, trust raises, replicated grants (revocations still apply) and config patches that would switch verified pairing, the relay or pin replication on. The policy folder and its committed observation in `.instar/state/machine-local/` are never synced, backed up, served or patchable over HTTP. Enforcement is inert until a host steward places the policy files.

## What to Tell Your User
Nothing changes unless a machine is given a local "no pairing here" policy. On such a machine, I refuse to pair with other agents or raise their trust there, and I keep its relay closed. You do not need to do anything.

## Summary of New Capabilities
Host-owned machine-local Threadline pairing and relay policy, with `403 machine-pairing-policy-refuses` on enrolled machines.

## Evidence
Spec `docs/specs/threadline-machine-local-pairing-policy.md`; side-effects review `upgrades/side-effects/threadline-machine-local-pairing-policy.md` with its second-pass and merge reviews.

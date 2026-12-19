# Side-Effects Review — Group: the server and the boot beacon report the port they bound

**Version / slug:** `group-server-bound-port-getter`

**Change class:** capability — ladder: not applicable: no config flag, the change only adds a read-only getter for the port the server and the boot beacon actually bound, and three tests use it instead of reserving a port

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| A read-only boundPort getter on AgentServer and BootHealthBeacon; three tests (BootHealthBeacon unit, listen-early boot e2e, context-budget delta hook e2e) start on port 0 and read it, instead of reserving a port | server-bound-port-getter.md | screened through Turns on main ee2fe2b3 (focused route), plus the Pi check; the receipts are named in the description |

The member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** cut on main ee2fe2b3, the commit's only parent.
- **Before READY:** the focused route runs the change once, with no retry, and the Pi check runs because the change touches src/server.

## Self-action
unbounded-self-action: none; none added: a getter with no product caller.

## Signal vs authority
No authority added.

## Multi-machine posture
Not a verifier change: neither file is in the verifier import graph. No paired install.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** upgrades/side-effects for port, free-port and EADDRINUSE fixes; src for an existing bound-port reader
- **Found:** 2026-11-23 (lifecycle-fixture-resource-isolation); the private boundPort in sameNetworkListener.ts
- **Differs:** those fixtures owned their listeners; these tests start the real server and the beacon, which could not report their port before

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. The independent source review passed for these files (cd383c77, then the revised head).

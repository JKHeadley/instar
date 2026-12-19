# Side-Effects Review — Group: the native hook events test starts its server on port 0

**Version / slug:** `group-native-hook-e2e-server-binds-port-zero`

**Change class:** capability — ladder: not applicable: no config flag, the change only makes one end-to-end test start its server on port 0 first and write the agent files with the port it bound

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| One e2e test (native-hook-events-lifecycle, flag on) starts AgentServer on port 0 first, reads boundPort, then writes the agent files and runs the update path and boot reconcile with that port | native-hook-e2e-server-binds-port-zero.md | screened through Turns (focused route) on the main it is cut on; receipts named in the description |

## Decision points
- **Base:** cut on main after #4788 lands, the commit's only parent.
- **Before READY:** the focused route runs the change once, with no retry. Test only: no Pi check (Chief 8bcd96d4).

## Self-action
unbounded-self-action: none; none added: test only.

## Signal vs authority
No authority added.

## Multi-machine posture
Not a verifier change. No paired install.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** upgrades/side-effects for port-reservation fixes
- **Found:** 2026-12-19 (server-bound-port-getter, #4788); 2026-11-23 (lifecycle-fixture-resource-isolation)
- **Differs:** the server start moves ahead of the update path because every earlier step needs the port

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. Independent source review passed for native-hook-events-lifecycle.test.ts; criterion 7 remains covered.

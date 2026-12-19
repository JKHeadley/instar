# Side-Effects Review — Group: the capstone and orders tests start their servers on port 0

**Version / slug:** `group-e2e-capstone-orders-bind-port-zero`

**Change class:** capability — ladder: not applicable: no config flag, the change only makes two end-to-end tests start their servers on port 0 and read the port they bound instead of reserving a port first

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Two e2e tests (live-test-capstone-alive, orders-come-back-alive) start AgentServer on port 0 and read boundPort instead of reserving a port; the orders test writes the bound port into its config for its loopback call | e2e-capstone-orders-bind-port-zero.md | screened through Turns (focused route) on the main it is cut on; receipts named in the description |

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
- **Found:** 2026-12-19 (server-bound-port-getter, #4788; lifeline-adoption-test-binds-port-zero, #4787); 2026-11-23 (lifecycle-fixture-resource-isolation)
- **Differs:** two more tests of the same shape; the orders test also records the bound port in its config

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. Independent source review passed for live-test-capstone-alive.test.ts and orders-come-back-alive.test.ts.

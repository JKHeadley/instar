# Side-Effects Review — Group: the lifeline adoption test binds its own port

**Version / slug:** `group-lifeline-adoption-test-binds-port-zero`

**Change class:** capability — ladder: not applicable: no config flag, the change only lets one e2e test bind its own loopback health server to port 0 and read the port back

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/e2e/lifeline-keep-server-adoption.test.ts: the loopback /health server listens on port 0 and the test reads the bound port back; the reserve-then-close helper is removed; every assertion is unchanged | lifeline-adoption-test-binds-port-zero.md | screened through Turns on main 96085969 (focused route); the receipt is named in the description |

The member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** cut on main 96085969, the commit's only parent.
- **Before READY:** the focused route runs the change once, with no retry. Product code is untouched.

## Self-action
unbounded-self-action: none; none added: test only.

## Signal vs authority
No authority added: every assertion is unchanged.

## Multi-machine posture
Not a verifier change: an e2e test file only. No paired install.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** upgrades/side-effects for port, free-port and EADDRINUSE fixes; tests/flaky-list.json for this file
- **Found:** 2026-11-23 (lifecycle-fixture-resource-isolation), which moved other lifecycle fixtures to OS-assigned ports
- **Differs:** that change covered other files; this one closes the same window in the lifeline adoption test

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. The independent source review passed for this test file.

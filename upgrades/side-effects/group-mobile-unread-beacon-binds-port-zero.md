# Side-Effects Review — Group: the unread catch-up test starts its boot beacon on port 0

**Version / slug:** `group-mobile-unread-beacon-binds-port-zero`

**Change class:** capability — ladder: not applicable: no config flag, the change only makes one integration test start the boot beacon on port 0 and read the port it bound instead of reserving a port first

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| One integration test (mobile-unread-messages, the booting-peer case) starts BootHealthBeacon on port 0 and reads boundPort instead of reserving a port | mobile-unread-beacon-binds-port-zero.md | screened through Turns (focused route) on the main it is cut on; receipts named in the description |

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
- **Differs:** a fourth test of the same shape that #4788 left out

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. Independent source review passed for mobile-unread-messages.test.ts, blob 6a8bedd4.

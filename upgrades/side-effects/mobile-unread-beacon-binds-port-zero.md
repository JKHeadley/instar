# Side-Effects Review — The Unread Catch-Up Test Starts Its Boot Beacon on Port 0

**Version / slug:** mobile-unread-beacon-binds-port-zero
**Date:** 2026-12-19
**Author:** Echo, Small Failures
**Second-pass reviewer:** Ladder Operations (non-author)
**Change class:** capability — ladder: not applicable: no config flag, the change only makes one integration test start the boot beacon on port 0 and read the port it bound instead of reserving a port first

## Summary of the change

Tier 1, test only. In tests/integration/mobile-unread-messages.test.ts, the test "a peer still booting (the boot beacon's typed 503) is a failure to retry, never done" reserved a port by listening on port 0, reading the port and closing the socket, then started BootHealthBeacon on that number. Another process can take the port in between, and the test then fails on a bind error unrelated to what it tests. It now starts the beacon on port 0 and reads the port from the beacon's boundPort getter (added by #4788), then points the peer at that port exactly as before. A check that the port is above zero is added. The two existing assertions are unchanged.

## Decision-point inventory

None: test only.

## 1. Over-block

None.

## 2. Under-block

None.

## 3. Level-of-abstraction fit

The port the beacon holds is read from the beacon itself.

## 4. Signal vs authority compliance

No authority change.

## 4b. Judgment-point check (Judgment Within Floors standard)

None.

## 5. Interactions

Depends on #4788 (BootHealthBeacon.boundPort). Cut on main after #4788 lands.

## 6. External surfaces

None.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change. No paired install.

## 8. Rollback cost

Revert the commit.

## Migration parity

No agent-installed file changes.

## Unverified, stated plainly

No recorded failure of this file names a stolen port (the Studio journal has no EADDRINUSE line); the change removes the window by construction.

## Seen before

- **Searched:** upgrades/side-effects for port-reservation fixes.
- **Found:** 2026-12-19 (server-bound-port-getter, #4788), which added the getter and moved three tests to it; 2026-11-23 (lifecycle-fixture-resource-isolation).
- **Differs:** this is a fourth test of the same shape, in the integration lane, that #4788 left out.

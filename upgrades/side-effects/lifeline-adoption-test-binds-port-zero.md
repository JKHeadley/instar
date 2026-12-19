# Side-Effects Review — The Lifeline Adoption Test Binds Its Own Port

**Version / slug:** lifeline-adoption-test-binds-port-zero
**Date:** 2026-12-19
**Author:** Echo, Small Failures
**Second-pass reviewer:** Ladder Operations (non-author)
**Change class:** capability — ladder: not applicable: no config flag, the change only lets one e2e test bind its own loopback health server to port 0 and read the port back

## Summary of the change

Tier 1, test only. tests/e2e/lifeline-keep-server-adoption.test.ts reserved a port with a helper that listened on port 0, read the port, closed the socket, and then bound the test's own loopback /health server to that number later. Between the close and the bind, another process on the machine can take the port, and the test then fails on a bind error that has nothing to do with the lifeline. The test's /health server now listens on port 0 itself, and the test reads the bound port from the server's address before any supervisor uses it. The reserve helper is removed. Every assertion is unchanged, and product code is untouched.

## Decision-point inventory

None in product code.

## 1. Over-block

None.

## 2. Under-block

None: the supervisors receive the same kind of port (the one the /health server really holds), and every assertion is unchanged.

## 3. Level-of-abstraction fit

The race is in the test fixture, so the fix is there. The listener is the test's own plain Node server, so its address is public; no private field is read.

## 4. Signal vs authority compliance

No authority change.

## 4b. Judgment-point check (Judgment Within Floors standard)

None.

## 5. Interactions

The port is read after the listen resolves and before the first supervisor is built, so every later use sees a bound port.

## 6. External surfaces

None.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Test only. This is not a verifier change.

## 8. Rollback cost

Revert the commit.

## Migration parity

No agent-installed file changes.

## Unverified, stated plainly

No failure of this file from a stolen port is on record; the change removes the window by construction. It is the first of the ten end-to-end files on the port-race list that needs no src change.

## Seen before

- **Searched:** upgrades/side-effects for port, free-port and EADDRINUSE fixes; tests/flaky-list.json for this file.
- **Found:** 2026-11-23 (lifecycle-fixture-resource-isolation), which moved other lifecycle fixtures to OS-assigned ports after an EADDRINUSE. The flaky list has no entry for this file.
- **Differs:** That change covered other files. This one closes the same window in the lifeline adoption test.

# Side-Effects Review — The Server and the Boot Beacon Report the Port They Bound

**Version / slug:** server-bound-port-getter
**Date:** 2026-12-19
**Author:** Echo, Small Failures
**Second-pass reviewer:** Ladder Operations (non-author)
**Change class:** capability — ladder: not applicable: no config flag, the change only adds a read-only getter for the port the server and the boot beacon actually bound, and three tests use it instead of reserving a port

## Summary of the change

Tier 1. Three tests reserved a port by listening on port 0, reading the port and closing the socket, then gave that number to AgentServer or BootHealthBeacon to bind later. Another process on the machine can take the port in between, and the test then fails on a bind error unrelated to what it tests. Neither class could report the port it actually bound, so a test could not simply start it on port 0.

- `src/server/AgentServer.ts` and `src/server/BootHealthBeacon.ts`: a read-only `boundPort` getter returns the port the listening socket holds, read from the socket's address. It is undefined before `start()` binds and after `stop()`. Nothing else changes: `config.port` is not written, and no caller in src reads the getter. The name follows the existing private `boundPort` in sameNetworkListener.ts.
- `tests/unit/BootHealthBeacon.test.ts`: every beacon starts on port 0 and the test reads boundPort. A new test checks that boundPort is undefined before start() and after stop(). The handoff test still rebinds the exact port the beacon released.
- `tests/e2e/listen-early-boot-lifecycle.test.ts`: the beacon starts on port 0, and its boundPort becomes the port. After the handoff, AgentServer binds that exact number, and the test asserts `server.boundPort` equals it, and that both getters are undefined when not bound.
- `tests/e2e/context-budget-delta-hook-alive.test.ts`: AgentServer starts on port 0. After start(), the test writes the bound port into the fixture config.json, which the installed hook reads when it runs, and passes it to the migrator.

## Decision-point inventory

None: a getter with no caller in product code.

## 1. Over-block

None.

## 2. Under-block

None.

## 3. Level-of-abstraction fit

The port a server holds belongs to the server that holds it. Reading it from the socket is the only correct source when the port was 0.

## 4. Signal vs authority compliance

No authority change.

## 4b. Judgment-point check (Judgment Within Floors standard)

None.

## 5. Interactions

None in production: nothing reads the getter. In the tests, every later use of the port comes after the bind it describes.

## 6. External surfaces

None: no route, config, storage format or network call.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change. A walk of the relative, non-type imports from the verifier roots in src/localVerify/verifierVersion.ts reaches 100 files and neither of the two server files. No paired install.

## 8. Rollback cost

Revert the commit.

## Migration parity

No agent-installed file changes.

## Unverified, stated plainly

No recorded failure of these three files names a stolen port; the change removes the window by construction. The other port-race files (orders-come-back-alive, live-test-capstone-alive, stall-coverage-gate-lifecycle, native-hook-events-lifecycle, and the CLI-spawned files) need the server's own loopback calls to use the bound port, which a read-only getter does not do. They are not in this change.

## Seen before

- **Searched:** upgrades/side-effects for port, free-port and EADDRINUSE fixes; src for an existing bound-port reader.
- **Found:** 2026-11-23 (lifecycle-fixture-resource-isolation), which moved other lifecycle fixtures to OS-assigned ports. sameNetworkListener.ts keeps a private boundPort.
- **Differs:** Those fixtures owned their listeners. These three tests could not use port 0 until the server and the beacon reported what they bound.

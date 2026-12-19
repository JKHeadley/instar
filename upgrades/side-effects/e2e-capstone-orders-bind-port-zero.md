# Side-Effects Review — The Capstone and Orders Tests Start Their Servers on Port 0

**Version / slug:** e2e-capstone-orders-bind-port-zero
**Date:** 2026-12-19
**Author:** Echo, Small Failures
**Second-pass reviewer:** Ladder Operations (non-author)
**Change class:** capability — ladder: not applicable: no config flag, the change only makes two end-to-end tests start their servers on port 0 and read the port they bound instead of reserving a port first

## Summary of the change

Tier 1, test only. Two end-to-end tests reserved a port (listen on 0, read it, close) and then started AgentServer on that number; another process could take the port in between.

- tests/e2e/live-test-capstone-alive.test.ts: both servers (enabled and dark) start on port 0. The route's loopback placement fetch is only built when no driver is injected, and this test injects driverForRequest; every request goes through supertest on getApp(). So nothing in the test needs a port chosen in advance. A check that each server's boundPort (#4788) is above zero is added.
- tests/e2e/orders-come-back-alive.test.ts: the follow-through pass calls the server's own GET /sessions?scope=pool over loopback, reading config.port when it runs (AgentServer.ts, remoteSession). bootServer now sets config.port to 0 before each boot, and after start writes the bound port (boundPort) into the same config object the server was handed, as a production config holds the port the server listens on. A boot that reports no bound port stops the server and fails.

Every existing assertion is unchanged. The unused net imports are removed.

## Decision-point inventory

None: test only.

## 1. Over-block

None.

## 2. Under-block

None.

## 3. Level-of-abstraction fit

The port is read from the server that holds it.

## 4. Signal vs authority compliance

No authority change.

## 4b. Judgment-point check (Judgment Within Floors standard)

None.

## 5. Interactions

Depends on #4788 (AgentServer.boundPort). Cut on main after #4788 lands. In the orders test the server is constructed with config.port 0; a constructor-time copy of the port (AgentServer.ts:6473, the stall gate's loopback) is not exercised by this test.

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

Not yet run. The Chief named live-test-capstone-alive from a Linux pass that differed (Throughput 423a5991); the Studio journal has no EADDRINUSE line for either file. stall-coverage-gate-lifecycle has the same reservation but needs a product change (its gate copies config.port at construction), and is not in this change.

## Seen before

- **Searched:** upgrades/side-effects for port-reservation fixes.
- **Found:** 2026-12-19 (server-bound-port-getter, #4788); 2026-12-19 (lifeline-adoption-test-binds-port-zero, #4787); 2026-11-23 (lifecycle-fixture-resource-isolation).
- **Differs:** the orders test also writes the bound port back into the config its loopback call reads.

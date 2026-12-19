# Side-Effects Review — The Native Hook Events Test Starts Its Server on Port 0

**Version / slug:** native-hook-e2e-server-binds-port-zero
**Date:** 2026-12-19
**Author:** Echo, Small Failures
**Second-pass reviewer:** Ladder Operations (non-author)
**Change class:** capability — ladder: not applicable: no config flag, the change only makes one end-to-end test start its server on port 0 first and write the agent files with the port it bound

## Summary of the change

Tier 1, test only. In tests/e2e/native-hook-events-lifecycle.test.ts, the flag-on test reserved a port (listen on 0, read it, close), wrote the agent's config.json and settings.json with it, ran the update path and the boot reconcile with it, and only then started AgentServer on that number. Another process could take the port in the gap. Now the server starts first, on port 0, and the test reads the port it holds from boundPort (#4788); the agent files are then written with that port and the update path and boot reconcile run as before.

The order inside the test changes: server start moves from step 3 to step 1. So that both files are present at boot, the agent files are written once before start (port 0) and rewritten with the bound port after it listens; AgentServer reads config.json while starting (mentor settings, delivery sentinel, maturation ladder) and reads no settings.json. Every assertion is unchanged; one check that the bound port is above zero is added. The flag-off test never starts a server and is unchanged.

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

Depends on #4788 (AgentServer.boundPort). Cut on main after #4788 lands. The test header now says that server.ts reconciles before it listens, while this fixture starts the listener first to obtain its port; the fixture proves the steps and their effects, not the production ordering. Ops reviewed criterion 7 (native-hook-events.md:186) as still covered.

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

No recorded failure of this file names a stolen port (the Studio journal has no EADDRINUSE line); the change removes the window by construction. Not yet run.

## Seen before

- **Searched:** upgrades/side-effects for port-reservation fixes.
- **Found:** 2026-12-19 (server-bound-port-getter, #4788); 2026-12-19 (mobile-unread-beacon-binds-port-zero, in preparation); 2026-11-23 (lifecycle-fixture-resource-isolation).
- **Differs:** here every step before the server needs the port, so the server start moves first; the others only swapped the bind.

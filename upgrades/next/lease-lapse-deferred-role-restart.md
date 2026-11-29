# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

When a development agent's machine loses its serving lease because its own renewals stopped being confirmed, and the lease still names it with no other machine holding it, the server no longer restarts straight away. It keeps every safety part of stepping down (jobs paused, writing stopped, the lease must be won back the normal way) and holds the role restart for up to 5 minutes of paused time per episode. When it gets the lease back in that window, there is no restart at all. A real takeover, a deliberate relinquish, the switch turned off, or any part of the boot that would keep acting without checking the role (such as Telegram polled by the server itself) returns to the restart path exactly as before.

Every lost lease now also leaves a durable episode in `logs/lease-lapse.jsonl` under the state folder: measurements taken when the lease was lost (event-loop delay over the lapse window, renew-timer gaps, each peer link's last success and failure class, load, clock delta), each later loss or regain, and one summary of how it ended. The authenticated `/health` shows an active deferral at `multiMachine.syncStatus.deferredRoleRestart`.

The behaviour is live on development agents and stays off on other agents (`multiMachine.deferRoleRestartOnSelfLapse`; an explicit `false` restores the previous path exactly). The attribution record and the `/health` field are on everywhere and change no behaviour.

## What to Tell Your User

If your main computer briefly loses its place as the computer in charge and nobody else takes over, it now gets back to work without restarting, which used to cost a minute or more each time and hold up the shared test line. Nothing changes about which computer is allowed to act: a machine that has stepped down still cannot run jobs or write until it wins the lease back. Each lost lease is now written down with measurements, so the next one can be explained.

## Summary of New Capabilities

- Development agents skip the role restart after a pure lease self-lapse with no other holder, within a bounded paused-time budget, and still restart at once on a real takeover.
- A per-episode lease-lapse record (`logs/lease-lapse.jsonl`) with measurements, edges and a summary, for explaining future losses.
- `/health` shows an active role-restart deferral.

## Evidence

- Unit: `tests/unit/role-restart-deferral.test.ts` (eligibility, every re-check row, paused-time budget under a flap, switch off, relinquish, lost ingress, single-outcome grace reconcile), `tests/unit/awake-boot-ingress-scan.test.ts` (Telegram modes, construction-site scan of server.ts), `tests/unit/lease-lapse-recorder.test.ts` (episode lines, bounded samples, unmeasurable fields, error classes).
- Integration: `tests/integration/lease-lapse-deferred-role-restart.test.ts` on real LeaseCoordinators sharing one lease store: self-lapse then own re-acquire with no restart request, a peer takeover read as a verified foreign holder, relinquish, grace.
- E2E: `tests/e2e/lease-lapse-deferred-role-restart.test.ts` on a real MultiMachineCoordinator: a real self-fence demotes with reason `lease-tick`, the deferral shows in `syncStatus`, and the re-acquire ends it with no restart; `tests/e2e/role-restart-wiring.test.ts` asserts the server.ts wiring.
- Spec: `docs/specs/lease-lapse-deferred-role-restart.md` (converged, 6 rounds).

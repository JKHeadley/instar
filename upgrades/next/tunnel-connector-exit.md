# The tunnel no longer says "running" after its connector has died

## What Changed

The agent's dashboard tunnel is a `cloudflared` child process the tunnel manager starts and owns. Nothing listened for that process ending once it was up: the manager kept the dead handle, `isRunning` stayed true, `GET /tunnel` said running, and the public address answered Cloudflare's 530 page while the local server answered 200. Seen on the Mini on 2026-12-04 (Machine Stewardship: local 200, public 530, no cloudflared process, `/tunnel` says running).

Each connector handle can now report its own exit (`onExit` on `TunnelProviderHandle`, filled in by the Cloudflare named and quick providers). The manager registers at every point where it takes a handle and, when the owned connector exits on its own, drops the handle and URL at once, records the `process-exit` attempt, moves the lifecycle from `active` to `retrying` (or from `relay-active` to `exhausted`, with the credential rotation every relay exit owes), writes the state file, emits `connector-exited`, and lets the existing background retry start a new connector: after 5 s when the connector had lived at least a minute, with the usual growing backoff when it keeps dying young, and the slow 15-minute cadence after the ladder is used up. An exit of a connector the manager itself stopped or already replaced is ignored (generation check); a self-heal switch-back re-checks its new connector once the relay is torn down. A handle without the hook behaves as before.

## Evidence

Unit tests in `tests/unit/tunnel-manager-rewrite.test.ts`: after a reported exit the manager is not running, the URL is null, the state file says `retrying`, `connector-exited` carries the provider and exit code, and the retry starts exactly one new connector; a connector dying young is restarted with growing backoff and one that lived is restarted at once; a late exit report from a stopped or from a replaced handle changes nothing; a hook-less handle keeps the old behaviour; the relay reports one exit to every listener once. `tests/unit/tunnel-self-heal.test.ts`: a relay connector's exit leaves `relay-active`, stops serving the relay URL and rotates credentials once.

## What to Tell Your User

If the dashboard link stops answering, the agent now notices within a moment and brings it back by itself, instead of reporting the tunnel as up while the address is dead.

## Summary of New Capabilities

- The tunnel's status is truthful: a dead connector clears "running" at once.
- The connector is restarted automatically when it dies, through the manager's existing retry path.

# When Another Machine's Test Run of a Change Fails, It Says Why

**Change class:** capability — ladder: not applicable: no config flag, a red PR answer from a peer also carries its masked failure lines

## What this is

Our test machines share the work. When one of them tests a proposed change and the tests fail, it reports only "failed" to the machine in charge. The reason stays where the tests ran, so finding it means going there.

## What changes

The report now also names the test files that failed, with the first error line of each. Passwords and keys of known kinds are hidden first. The machine in charge writes this into its own log.

## What stays the same

Nothing decides anything from this detail. Whether a change may be merged is judged exactly as before.

## How to undo it

Revert the change.

## Seen before

- **Searched:** PeerMainRun in peer.ts, the run-detail lines of LocalVerifyService.ts and everything that reads them
- **Found:** the same detail already travels for a failed check of main, in the signed answer's `run` field; the peer already writes the full line to its own log. An earlier carrier of this change, of 2026-12-19, was never issued
- **Differs:** a failed run of a pull request now carries the detail too, masked first

## What to decide

No action is needed from the owner.

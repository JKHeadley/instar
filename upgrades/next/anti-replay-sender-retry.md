<!-- bump: patch -->

## What Changed

When two signed requests from one machine reach another machine in the wrong order (for example, one over Tailscale and one over the tunnel), the receiver refuses the earlier-numbered one as a possible replay. Until now that refusal was final, so a message, a lease renewal or a handoff step could fail for no real reason. The receiver now signs each sequence refusal, saying the highest number it has seen, and the sender checks that signature and retries once with a fresh number above it. A refusal that is not signed by the expected machine is never retried, and nothing runs twice on the receiver. All twenty places that send signed requests between machines now go through one shared sender that does this, including messages, leases, handoffs, live tail, document and team syncing, remote desktop and the machine handoff command. Each retry is written to logs/machine-auth-retries.jsonl. Request numbers also stay close to the clock, so an old counter no longer drifts ahead of the others.

## What to Tell Your User

Messages and coordination between your machines fail less often when two of them happen to cross on different network routes. You don't need to do anything.

## Summary of New Capabilities

Signed sequence refusals between machines, a single retry on a verified refusal, a retry record per machine, and a test that blocks any new code from sending signed requests outside the shared sender.

## Evidence

- On 2026-11-29 the Laptop and Mama refused Studio requests with 403 "Anti-replay check failed": two signed requests from the Studio crossed on different routes, and the lower-numbered one was refused as a replay.
- Unit tests: every migrated sender retries once on a signed refusal and keeps its old failure path on an unsigned 403. The receiver signs only on the sequence branch, after the request verified, and records the refused nonce first. A forged, mismatched or replayed refusal is never retried. The no-bypass scan refuses any new direct signer. 148 tests across 14 files passed on this tree.
- Integration: `tests/integration/anti-replay-two-route.test.ts` drives two real servers with requests crossing out of order.


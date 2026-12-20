# Side-Effects Review — The Quota-Pacing Down-Peer Test Keeps Its Port Held

**Version / slug:** test-quota-pacing-down-peer-port-held
**Date:** 2026-12-19
**Author:** Echo, Small Failures (from the Chief of Staff 70bc8499, relaying Scaling f19d1047)
**Second-pass reviewer:** to be named after the non-author review
**Change class:** capability — ladder: not applicable: no config flag, the quota-pacing pool fan-out test keeps its down peer's port held so no later server can reuse it

## Summary of the change

tests/integration/quota-pacing-routes.test.ts, 'pool fan-out: a peer that is down is named; a peer with invalid summaries is dropped and counted':
- Before: the down peer was an express server on port 0 that the test closed at once. The freed port could be handed to the next port-0 bind, the junk peer, so both peer URLs reached the junk server. Then couldNotRead was empty, and line 147 (`toHaveLength(1)`) failed. Scaling named this race as the likely cause; it is not proven from a failing run.
- After: a net server on port 0 that destroys every connection holds the port for the whole case, and is closed in a finally block. A destroyed connection makes the peer fetch throw, so the route's existing fan-out classifies it as 'unreachable', the reason the test already expects.
- The couldNotRead length check now prints both URLs and the couldNotRead list when it fails.
- No assertion's expected value, timeout or src file changes.

## Decision-point inventory

None.

## 1. Over-block

None.

## 2. Under-block

If the failure has another cause, the new message shows both ports and the actual list.

## 3. Level-of-abstraction fit

The one test case.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

The listener is closed in finally, so a failing assertion cannot leak it. The other cases and the shared peer() helper are unchanged.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** tests that close a server to stand for an unreachable peer.
- **Found:** this case alone in the file.
- **Differs:** the port stays held.

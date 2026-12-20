# Side-Effects Review — The Quota-Pacing Down Peer Drops the Connection After the Request Arrives

**Version / slug:** test-quota-pacing-down-peer-drops-on-request
**Date:** 2026-12-20
**Author:** Echo, Small Failures (asked for by the Chief of Staff, 2a118431)
**Second-pass reviewer:** Ladder Operations (see below)
**Change class:** capability — ladder: not applicable: no config flag, the quota-pacing pool fan-out test drops its down peer's connection after the request arrives so Node 20 sees the close

## Summary of the change

tests/integration/quota-pacing-routes.test.ts, 'pool fan-out: a peer that is down is named; a peer with invalid summaries is dropped and counted':
- Before: the down peer was a listener that destroyed each connection on accept (#4825). On GitHub the case failed in Integration Tests and in Unit Tests (node 20, shard 4/4) from that merge on: the route reported the peer as 'deadline', the test expects 'unreachable'.
- After: the listener destroys the connection when the first bytes of the request arrive, and ignores socket errors.
- No expected value, time limit or src file changes.

**Cause, reproduced on Node 20.20.2 (undici 6.24.1), macOS:** when the close reaches the client before fetch has finished attaching to the socket, fetch raises no error and waits until its abort signal fires. Over 200 tries each, a drop on accept hung once on Node 20 and never on 22 or 24. A drop on the first request bytes failed at once in all 200 on 20, 22 and 24.
**Not measured:** why GitHub's Linux machines hit this every time. That the same race is the reason there is inferred from the reported reason ('deadline') and the Node version.

## Decision-point inventory

None.

## 1. Over-block

None.

## 2. Under-block

A real peer that accepts and closes at once can still be reported as 'deadline' on Node 20. That is a true, only slower, description of a peer that did not answer, and the route still names it. This change does not alter it.

## 3. Level-of-abstraction fit

The one test case.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

The port is still held for the whole case and closed in finally, so the fault #4825 fixed stays fixed. The other cases and the shared peer() helper are unchanged.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change.

## Self-action

unbounded-self-action: none; none added: test only.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** tests/ for servers that destroy or end a connection on accept.
- **Found:** this case, and tests/unit/telegram-connect-attempt-window.test.ts, which connects with net.connect and only needs the connect event.
- **Differs:** #4825 kept the port held; this changes when the holder drops the connection.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.

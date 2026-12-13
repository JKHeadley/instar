# Side-Effects Review — graph test servers hold pooled connections open

**Version / slug:** `graph-fixture-keepalive`

**Change class:** correction — corrects: observed: on 12 Dec 2026 graph integration tests failed their first pass with graph-peer-unavailable, graph-bootstrap-peer-unavailable and fetch failed; a read of #4654's 18:00 PT run placed the failure as a transport error from the live in-process peer before any response (29.96 s total, no abort), not a deadline — surface: tests/helpers graph fixture servers

## Summary of the change

- New `tests/helpers/fixtureSockets.ts`:
  - `holdFixtureSocketsOpen(server)` sets `keepAliveTimeout` to 120 s and `headersTimeout` to 121 s.
  - `closeFixtureServer(server)` stops a server for real: it starts `close()`, drops every socket with `closeAllConnections()`, then awaits the close callback. A server that is already stopped just drops leftovers.
- `tests/helpers/conversation-graph-runtime.ts`:
  - `listen()` (the runtime peers and the witness app) uses `holdFixtureSocketsOpen`.
  - afterEach and `stopGraphRuntimeFixturePeer` close through `closeFixtureServer`.
- `tests/helpers/graph-default-planned-transition.ts`: the two ConversationGraphDefault peer servers use both helpers; cleanup was closeAllConnections-then-close and is now close-then-closeAllConnections.
- New `tests/unit/fixture-sockets.test.ts`, bounded (5 s): it checks the settings; that an idle close refuses the next request; that a close during a held response settles and no later request reaches the handler; and that a double close is safe.

Harm prevented: first-pass graph failures on a loaded test machine. Each costs a retry, a main check's clean baseline, or a group's run (tonight's Group 3 pass). The likely mechanism: undici reuses a pooled keep-alive socket. Node's 5 s server idle timer closes it while a loaded test process (event-loop stalls of 1 to 5.5 s) writes the next request onto it, so the call fails before any response.

## Decision points
- **Test-only:** production servers keep Node's defaults; src is untouched.
- **Teardown and simulated offline peers are not held open:** with long keep-alive, a bare `close()` leaves an active socket serving further requests on the same listener, with its callback pending (Scaling reproduced it on Node 22.23.5). So every fixture close goes through `closeFixtureServer`. A loopback probe on Node 22.23.5: a close during a held response settled in 1 ms, the held request was dropped (UND_ERR_SOCKET), the next request was refused (ECONNREFUSED), and the handler ran once.
- **Not a deadline change:** the read found no deadline fired, so no deadline is raised.
- **The check:** the graph-transport-cause car labels the next occurrence's transport failure. If the label names something other than reset or closed, this mechanism is wrong, and we look again (Chief 19:08).
- **Undo:** remove the two settings in `holdFixtureSocketsOpen`; the explicit close stays correct either way.

## Self-action
unbounded-self-action: closed. Test fixture setting only.

## Signal vs authority
No change.

## Multi-machine posture
None: tests only.

## Rollback cost
Revert the commit.

## Seen before

Searched: graph-peer-unavailable | graph-bootstrap-peer-unavailable | keepAliveTimeout (tests/helpers, src/server, this week's cars)
Found: #4637 graph-peer-deadline (test peer calls 30 s), which treated the family as a deadline; tonight's read showed no deadline fired
Differs: this addresses the connection being closed under the request, not its time limit.

## Second-pass review

**Reviewer:** Scaling the Test Line, an independent session that wrote none of this change, 12 Dec 2026 19:16 PT: CONCUR on exact tree c9b12d5b, after two holds (a bare close with long keep-alive kept active sockets serving; a 100 ms sleep race in the active-close test), both fixed.

> CONCUR on c9b12d5b68994d5014955e3c5903dbcccb3f7c3f. Only the unit test changed from 3c6bbd51. The handler signals after assigning release, the timer clears and cleanup runs in finally. I replayed the active case with the same 160 ms event-loop stall on Node 22.23.5 using the tree's helper and test logic with Node assertions. One handler hit, shutdown settled and the next fetch failed. This was a loopback probe, not the Vitest screen.

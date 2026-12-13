# Side-Effects Review — graph inventory starts open a fresh connection and are sent at most once

**Change class:** correction — corrects: observed: a graph inventory start could fail with a reset when it reused a pooled idle socket that the other machine had just closed, although that machine was healthy (the same race #3932 fixed in the test fixture), and the registered-peer loop then offered the same start to the next address, which can allocate a second snapshot slot — surface: managed witness and registered-peer inventory starts
**Version / slug:** `graph-inventory-fresh-connection`
**Date:** `2026-12-13`
**Author:** `Echo (helper for Project Momentum)`
**Second-pass reviewer:** Project Momentum (Codex)

## Summary of the change

Harm prevented: an inventory start allocates a snapshot slot on the custody host. A reused idle socket could reset the request although the host was healthy, and after a dropped or non-OK answer the registered-peer loop sent the same start to the peer's next address, so one start could take two slots.

- The witness client and the registered-peer runtime send an inventory start (`POST /v1/agents/<id>/inventory-exports`) over a dedicated non-keep-alive undici transport (`src/core/graphInventoryFetch.ts`), so it always opens a fresh connection.
- In `ConversationGraphReplicationRuntime.request`, once an inventory start has been sent to one address, a dropped response, a non-OK answer or a bad answer ends the loop. Addresses skipped before sending (URL allowlist refusal, credentials or query in the URL) do not count, so the start still reaches the first allowed address. Every other action keeps its existing failover to the next address.

## Side effects

- Over-block. Inventory startup pays one TCP connection and, for HTTPS, one TLS handshake per export; the existing deadline includes this setup. A start whose first allowed address drops the answer now fails instead of trying the next address; the caller sees `graph-peer-unavailable-<label>` (or `graph-peer-unavailable` for a non-OK answer) and can start again, which is the existing outcome when every address fails.
- Under-block. A fresh socket still fails if the peer or network is unavailable. Inventory pages and other witness calls keep the existing transport and failover.
- Abstraction. The transport, which owns sockets, decides the connection; the peer loop, which owns address iteration, decides the one-send rule.
- Signal versus authority. Connection selection and send count only. The certificate, registry and signed-response checks still decide which results are accepted.
- Interactions. The dedicated HTTP/1.1 dispatcher does not use the Node global fetch dispatcher for inventory startup, and honors Node's environment-proxy opt-in. Request signing, the bearer header, the per-address timeout, the URL allowlist and the response size limits (3 MiB witness, `MAX_BYTES` peer) are unchanged. #4658's fixed transport failure labels still apply: the undici `fetch` throws the same `TypeError('fetch failed')` with an undici cause, and the call sits inside the same labelled try.
- External surfaces. Paths, signed payloads, statuses and response bounds are the same. Other fetches are unchanged.
- Multi-machine posture. The managed witness and enrolled peers use the same connection policy. Local owned custody runs without HTTP.
- Rollback. Reverting the code needs no data changes.

## 6b. Operator-surface quality

User-facing behavior is limited to fewer avoidable inventory read failures and no doubled snapshot allocation.

## Tests

- `tests/integration/graph-inventory-transport.test.ts`: one socket per request, no replay of a dropped response on the dedicated transport, the #4658 label on a drop, and the path matcher (only the start, not pages or other calls).
- `tests/integration/graph-inventory-start-once.test.ts`: a peer with two allowed addresses plus one skipped before sending; a dropped response and a non-OK answer each send the start exactly once, to an allowed address, signed and with the bearer; a non-start custody call whose first address answers non-OK still falls through to the second.

## Seen before

- Searched: open and merged pull requests for "graph inventory fresh connection", the git history of `src/core/GraphWitnessClient.ts` and `src/server/ConversationGraphReplicationRuntime.ts` on main `62c15b6d26`.
- Found: #3932 (merged 2026-11-27) gave the witness test fixture one request per socket for the same idle-socket race; #3929 (opened 2026-11-26, closed 2026-12-13, superseded by #3933); #4658 (merged 2026-12-13 UTC) added fixed transport failure labels to both paths.
- Differs: #3932 changed only the test fixture, and #4658 only labels failures. This change makes the product's inventory start use a fresh connection and stops the peer loop from sending one start twice.

## Rebuild of 13 December 2026

Rebuilt from #3933 head `e90072ff36` onto main `62c15b6d26`. Main had since added #4658's transport diagnostics: the witness client wraps its fetch in a try/catch that rethrows `fetch failed: witness transport <label>`, and the peer runtime records a fixed `lastFailure` label and uses a configurable peer timeout and URL allowlist. All of that is kept; the fresh-connection call sits inside the same try.

## Revision r1 of 13 December 2026

Project Momentum's review of `6aa22dd0` found that the registered-peer loop still offered an inventory start to the next address after a dropped or non-OK answer. The loop now sends a start at most once (see the summary), with the two-endpoint regression above. The record moves from a Tier 2 trace that pointed at an unrelated spec (`docs/specs/conversation-effort-hierarchy-v3.md`, whose Related work warning was not this change's) to a Tier 1 trace: a small correction with no spec of its own.

**Side effects:** Starting an inventory pays the cost of a new connection.

## Second-pass review

**Reviewer:** Project Momentum (Codex), independent of the rebuild author.

CONCUR for screening e0733fc4. The peer loop checks the address before marking an inventory request as dispatched. Once sent, an exception, an unsuccessful response or an invalid reply cannot cause another send in that loop. Other custody calls retain their existing failover. The signed request, timeout, response size check and failure labels are intact. The added integration cases distinguish a dropped response, a rejected request and a read that can try another address. Runtime results are pending.

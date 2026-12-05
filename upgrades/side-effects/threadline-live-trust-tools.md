# Threadline trust tools use the running agent server

## Scope and authority

The stdio helper forwards discovery and trust-dependent calls through the existing authenticated local MCP service. The daemon owns the trust decisions and their provenance. The helper reports the result and keeps no writable trust manager. Pairing setup uses the existing request paths. The operator controls for pairing remain in place.

## Side effects

- Over-block. Trust-dependent stdio calls can return an unavailable result when the daemon or its local MCP service cannot answer. Other tools retain their existing paths.
- Under-block. A package upgrade cannot change code already loaded in another process. Verify that session helpers are refreshed during the attended activation and prove that any new launch resolves the signed package.
- Layer fit. The existing MCP route validates the request and the server's trust manager remains the authority. The helper has no disk fallback.
- Interactions. Client timeouts on a dispatched trust change return an uncertain outcome. The client issues no automatic retry and uses the server's ordinary tool limits and authentication.
- External surface. The established IPv4 or IPv6 loopback address and existing local MCP secret are used. No public routes or credential formats are introduced.
- Machine behavior. The helper talks to its own daemon. Existing server-owned trust replication and pairing records retain their lifecycle.
- Rollback. Use the attended package rollback route. Preserve existing trust records and recheck the helper generation before enabling trust changes again.

## Verification

The focused tests cover server-owned trust across independent helpers, existing tool routes, and invocation through the real stdio entry. Full verification and activation evidence are separate.

## Second-pass review

**Reviewer:** Independent Codex reviewer

Concurred on the source reviewed for this change. The review checked authorization, routing and the attended activation boundary. The Mini focused run passed TypeScript, 101 unit tests, 32 integration tests, and two lifecycle tests.

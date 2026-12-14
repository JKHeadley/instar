# Side-Effects Review — Keep publishing tests local

**Version / slug:** `local-publishing-tests`

**Change class:** no-behaviour-change — only test transports and the explicit live test configuration change

## What changes

All five Telegraph and seven private viewer cases remain in the ordinary end-to-end suite. The live configuration in tests/live/publishes-public-pages-and-opens-tunnel.config.ts selects just those files. Running it publishes public pages and opens an external tunnel. It is for an explicitly authorized live check only.

## Decision-point inventory

Only an explicit Vitest provided value selects live clients. Ordinary runs never need an external network permission. No product, verification selection rule or protected gate changes.

## 1. Over-block

Local fixture errors fail directly. The tunnel cases require the signed view and health requests to succeed. A missing or unreachable live tunnel now fails the explicit live check instead of silently returning from its assertions.

## 2. Under-block

The local tests cannot prove that Telegraph is available or that a Cloudflare connector can start. The separate live suite exercises both. A local pass makes no claim about either provider.

## 3. Level-of-abstraction fit

Telegraph still converts Markdown, posts JSON, tracks both pages, edits one and reloads state. An in-memory transport checks the requests. A single injected provider replaces the outside connector. The manager, health probe, signed URL, real HTTP listener and HTML rendering still run.

## 4. Signal vs authority compliance

Test results are signals under docs/signal-vs-authority.md. No local result grants permission to publish anything. The production clients and their authorization remain unchanged.

## 5. Interactions

The local transport checks endpoint paths and request data. The tunnel fixture forwards only to its own IPv4 loopback port, refuses redirects and checks shutdown. Each file restores its fetch stub and environment. The live viewer uses a fresh random server credential. Only the signed link is used for the view read.

## 6. External surfaces

The previous normal path created a fresh instar-test account, two public pages under Instar E2E Test and one edit. The text consisted of fixed formatting examples and an edit example. A lost response could cause repeated creates. The temporary token enabled edits while held. TelegraphService offers no delete operation, and teardown removed the temporary publishing.json with the token. We cannot remove earlier pages with those discarded credentials. No page lookup or cleanup was attempted.

The previous viewer fixture tried to open a quick tunnel and stopped it at teardown. Successful publication of a tunnel cannot be inferred from the old test result. Live execution retains these external effects and belongs outside change verification.

## 7. Multi-machine posture

All machines receive the same local fixtures. A regular screen must use vitest.e2e.config.ts and exercise the twelve case titles. The separate live configuration was not run during development.

## 8. Rollback cost

Reverting restores public writes and outside connection attempts in ordinary tests. Review that effect before rollback. No installed settings or persisted product data need migration.

## Seen before

Searched: telegraph-publish | tunnel-private-view | INSTAR_TEST_ALLOW_NETWORK | externalOutage
Found: 2026-12-10, #4522 restricted fetch in tests. On 2026-12-11, #4565 narrowed live Telegraph outage skips.
Differs: A live opt-out in the test and a separate connector process could still reach outside the machine. The ordinary tests now provide local responses. The live configuration preserves the outage rules for Telegraph.

## Self-action

unbounded-self-action: n/a. No new retry loop. Only explicit live tests use the existing bounded request retries.

## Second-pass review

**Reviewer:** Gap Fixes Go Live, an independent session that wrote none of this change, 14 Dec 2026 08:45 PT: CONCUR on 131180be (patch c8da4d35, on main 3f808b20). Per-change runs make no outside connection from either file, and the tests assert it. Telegraph: TelegraphService calls the global fetch at call time, so the in-memory stub answers every call, and nothing is ever forwarded. verify() checks every URL that ran against the four API paths and the page path. Tunnel: TunnelManager's injected providers replace the default pool (line 255) and its injected fetch serves /health (line 259), so no cloudflared runs. The stub accepts only the viewer.invalid origin, and every target is 127.0.0.1 on the bound port. Underneath, the transport is the setup file's loopback-only guard. Live mode is chosen only by the separately named config's provide value; an inherited INSTAR_TEST_ALLOW_NETWORK does not choose it, and the live suite's name says it publishes. Three notes, none holding: (1) the tunnel test no longer skips on a failed live tunnel, so the live suite now fails on Cloudflare trouble, which suits a deliberately run suite; (2) tests/ is outside tsconfig, so the config's `provide` key is not type-checked; (3) this patch carries no record, so the Chief's line on whether the published pages can be removed with the temporary token belongs in your record. Source review only; I ran no tests.

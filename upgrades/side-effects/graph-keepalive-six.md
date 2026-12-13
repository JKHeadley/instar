# Side-Effects Review — six graph test files hold pooled connections open

**Version / slug:** `graph-keepalive-six`

**Change class:** correction — corrects: observed: pooled keep-alive socket reuse race in graph tests (12 Dec) — surface: six graph test files, tests only

## Summary of the change

Each in-process http server these files start is wrapped with `holdFixtureSocketsOpen(...)`, and each close of those servers is now `await closeFixtureServer(server)`, both from `tests/helpers/fixtureSockets.ts` (already on main). Closes that simulate a restart or an offline peer also go through `closeFixtureServer`, which stops accepting and drops every socket, so a restart on a new port behaves the same. No timing, assertion or logic change.

Per-file sites changed:
- `tests/integration/graph-witness-membership.test.ts`: 6 listens wrapped (recovery-upload server and its two restarts, historical-witness server and its restart, `host()` archive servers); 4 closes (the `close()` helper, which was closeAllConnections-then-close; the historical-witness restart close and its finally; the archive-servers finally loop).
- `tests/integration/graph-native-source-upload.test.ts`: 1 listen wrapped; 1 close (the cleanup entry).
- `tests/integration/conversation-graph-source-recovery.test.ts`: 1 listen wrapped; 1 close (afterEach loop).
- `tests/e2e/conversation-graph-replication-lifecycle.test.ts`: 1 listen wrapped; 2 closes (afterEach, and the mid-test stop).
- `tests/integration/graph-witness-source-recovery.test.ts`: 1 listen wrapped (`listen()` helper, used for the first start and the restart); 2 closes (the restart close and the closer entry). The restart close passes `server!` because `server` is assigned inside the nested `listen()` helper, which tsc cannot see; type-only.
- `tests/unit/conversation-graph-replication-security-review.test.ts`: 1 listen wrapped; 1 close (afterEach).

Sites left: none. No close sat in a sync callback.

Harm prevented: first-pass graph failures on a loaded test machine, each costing a retry or a run, when a pooled request lands on a socket Node's 5 s idle timer just closed.

## Decision points
- **Test-only:** src is untouched; production servers keep Node's defaults.
- **Error handling on close:** the old closes in four files ignored a close error; `closeFixtureServer` rejects on one but returns at once for a server that is already stopped, which is the only expected error case (ERR_SERVER_NOT_RUNNING).
- **Undo:** revert the commit.

- **Cleanup registered at the first listen (graph-witness-source-recovery):** the non-author read found that the test registered its server cleanup only after the restart, so an error in appendLocal or prepare left the first listener running. The cleanup is now registered right after the first listen and reads the current listener and runtime when it runs, so it covers the restarted listener too; the duplicate registration after the restart is removed.

## Self-action
unbounded-self-action: closed. Test fixture setting only.

## Signal vs authority
No change.

## Multi-machine posture
None: tests only.

## Rollback cost
Revert the commit.

## Seen before

Searched: holdFixtureSocketsOpen | closeFixtureServer | keepAliveTimeout (tests/helpers, the six graph test files, this week's cars)
Found: graph-fixture-keepalive (#4659), 12 Dec 2026: the same helper, applied to the shared graph fixtures in tests/helpers
Differs: this applies the same helper to six test files that start their own servers instead of using the shared fixtures.

## Second-pass review

**Reviewer:** Scaling the Test Line, an independent session that wrote none of this change, 12 Dec 2026: CONCUR on ce99f371 (all 11 listener sites held, no bare close of a held server, restarts await shutdown before the new listen), with one existing cleanup gap in graph-witness-source-recovery; delta CONCUR on 20a401ee after the cleanup was registered at the first listen. Source and diff review; Turns screens at runtime.

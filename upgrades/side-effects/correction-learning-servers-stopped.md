# Side-Effects Review — the correction-learning end-to-end test stops its servers before removing their folders

**Version / slug:** `correction-learning-servers-stopped`

**Change class:** correction — corrects: observed: on the Studio main check of 370643e4 (12 Dec 2026, 18:51 PT), tests/e2e/correction-learning-lifecycle.test.ts failed its first pass with all 6 of its tests passed — surface: the four afterAll blocks in tests/e2e/correction-learning-lifecycle.test.ts

## Summary of the change

Test file only; no src file changes.

- `tests/e2e/correction-learning-lifecycle.test.ts`: the file builds five `AgentServer`s (Phase 1: `onServer` and `offServer`; Phases 2, 3 and 4: `server`) and stopped none of them. Each `afterAll` removed the server's folder with `SafeFsExecutor.safeRmSync` while timers, stores and pollers started by the constructor could still be running. Each `afterAll` is now async and awaits `stop()` on its phase's server(s) before the existing removal lines (Phase 1 stops both servers before either removal). The removal lines are unchanged.

The cause is inferred, not proven: a file passing every test yet failing its pass fits an unhandled error raised after the last test, such as a late write into an already-removed folder. The failure cause lines change (car 809) records the error text next time; that is the check. If the failure recurs with a different error, this change was not the fix.

`stop()` on a never-started server: the tests only call `getApp()`, never `start()`. `AgentServer.stop()` guards every teardown step with optional chaining or a null check, and its final step resolves at once when no HTTP listener exists (`if (!this.server) { resolve(); return; }`). Other e2e files already await `server.stop()` on servers used only through `getApp()` (for example `tests/e2e/a2a-peer-health-alive.test.ts`). Spot check of the constructor's timers and pollers (usage ledger, parallel-work sentinel, feature-metrics prune, Gemini pay-as-you-go, MCP idle offload, recon and metered sweeps, spend alert, feedback drain and disarm, usage puller, resource ledger poller and sampler, credential sweeper, growth digest): each is ended in `stop()`. One exception found: the process-footprint monitor, built only when its dev gate resolves on, has no line in `stop()`. It does not write into the agent folder, and this change does not touch src.

## Decision points

None. No block/allow surface, no gate, no runtime decision is added or changed.

## Self-action

unbounded-self-action: n/a (closed). Test-only change; no src file, timer, retry or action is added.

## Signal vs authority

No signal or authority surface. Nothing here decides, blocks or acts in the product.

## Multi-machine posture

Not applicable. Test-only; no state, sync or machine-specific path changes.

## Rollback cost

Revert the one test file. No data, migration or agent-installed file is involved.

## Seen before

Searched: correction-learning-lifecycle afterAll stop | AgentServer stop before safeRmSync in e2e tests | the day's first-pass failure list for 370643e4
Found: none found for this file; the pattern of awaiting `server.stop()` in afterAll already exists in other e2e files on a server that is never started (for example tests/e2e/approval-request-delivery-lifecycle.test.ts lines 36-38: it constructs AgentServer, registers an awaited stop and uses getApp without starting a listener)
Differs: this file never adopted that pattern; the change brings it in line, nothing new.

## Second-pass review

**Reviewer:** Identity and Security Levels, an independent session that wrote none of this change, 12 Dec 2026 19:42 PT: CONCUR on exact tree 531e844c.

> I compared the exact tree with de7b971c. All five servers are awaited before their folders are removed, both in phase one before either removal. Assertions are unchanged. The graph inventory binding tolerates an absent worker and HTTP teardown resolves without a listener. Static review only, no Vitest run. The original cause remains inferred.

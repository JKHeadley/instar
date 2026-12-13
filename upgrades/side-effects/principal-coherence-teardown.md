# Side-Effects Review — the principal-coherence integration test stops its server before removing its folder

**Version / slug:** `principal-coherence-teardown`

**Change class:** correction — corrects: observed: tests/integration/principal-coherence-signal.test.ts failed its first pass on the Studio main check of 20227e79 (12 Dec 2026) with ENOTEMPTY removing its state folder, because the server it built was never stopped — surface: that test's teardown only

## Summary of the change

Test file only; no src file changes.

- `tests/integration/principal-coherence-signal.test.ts`: each test builds one `AgentServer` and the old `afterEach` only removed its folder with `SafeFsExecutor.safeRmSync`, never stopping the server. `afterEach` is now async: it awaits `server.stop()` first, then runs the same removal line. Assertions are unchanged.

**The writer, inferred, not proven.** The mechanism is proven: rimraf lists `.instar/state`, a file appears, and `rmdir` fails with ENOTEMPTY. The writer is not the principal-coherence observe append: it exposes no promise, but after its one `await import(...)` it appends every finding in one synchronous loop (`src/server/routes.ts` around line 6969), and every test that expects a write already waits for the audit count (`waitForAudit`) before ending; the tests that expect no write produce no findings, so it returns before writing. The writer is therefore one of the timers, pollers or stores the `AgentServer` constructor starts against the agent folder (for example the route-start record or the history-acquisition worker, both ended in `stop()`); which one was not identified.

`stop()` on a never-started server: these tests only call `getApp()`. `AgentServer.stop()` guards each teardown step with optional chaining or a null check and resolves its final HTTP step at once when no listener exists, the same as the earlier change for the correction-learning test.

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

Searched: AgentServer never stopped before safeRmSync in test teardown | ENOTEMPTY on .instar/state in afterEach/afterAll
Found: correction-learning-servers-stopped (#4660, landed on main 12 Dec 2026) — the correction-learning end-to-end test removed the folders of five servers it never stopped; each afterAll now awaits stop() first.
Differs: same pattern, applied to this integration file's single afterEach; nothing new.

## Second-pass review

**Reviewer:** Identity and Security Levels, an independent session that wrote none of this change, 12 Dec 2026: CONCUR on 50975a9f. The hook keeps the fixture locally and awaits shutdown before the same folder removal; the HTTP close path handles a missing listener; the five tests keep their audit, delivery and observe-only checks; no production or protection change. The writer behind ENOTEMPTY remains inferred. Source review and diff check only; Turns screens.

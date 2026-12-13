# Side-Effects Review — the graph normal CLI boot test keeps the server's boot npm check from outliving it

**Version / slug:** `normal-cli-boot-offline-npm`

**Change class:** correction — corrects: observed: tests/e2e/conversation-graph-normal-cli-owned-boot.test.ts failed its first pass on the Studio main check of 62c15b6d (13 Dec 2026) with ENOTEMPTY removing its temp folder, because the server's detached boot npm check kept writing there after the test stopped the server — surface: that test's child environment and its final removal only

## Summary of the change

Test file only; no src file changes.

- `tests/e2e/conversation-graph-normal-cli-owned-boot.test.ts`:
  - The CLI child's environment now sets `npm_config_offline='true'` next to its existing `npm_config_cache`. The server's boot update check (`npm view instar version`) no longer waits on the network registry (it should fail with ENOTCACHED), so the detached npm process should end far sooner. Not proven: npm can still start late or write logs, and which writer raced the removal is inferred; the backstop below covers what remains. `UpdateChecker.check()` already treats a failed npm call as "offline" and returns the last known state; nothing in the test reads the update result or needs npm network access.
  - The final `temporary` removal now passes `maxRetries: 25, retryDelay: 100` (about 32 s worst case, inside the 120 s test timeout; returns at once normally) as a backstop. Every other removal is unchanged.
  - The header comment now says npm runs offline, instead of "public npm metadata checks are allowed".

## Proven and inferred

- **Proven from source:** every boot calls `updateChecker.check()` (src/commands/server.ts), which runs `npm view instar version` with a 15 s limit through `runWithDeadline` (src/core/UpdateChecker.ts:185), spawned detached in its own process group. Its cache was set inside `temporary`. The server's shutdown exits without signalling that group, and the test's stop() waits only on the direct child.
- **Proven from the log:** both failures (29 Nov PR #4121; 13 Dec main 62c15b6d) are `rmdir` on the root temp folder after the default 10 x 100 ms retries, so a writer was still active more than 5 s after stop(). npm's 15 s + 5 s grace window fits; nothing else found does.
- **Inferred:** that the reappearing entry is `npm-cache` (the log is cut before any leftover name).

## Same shape elsewhere (not changed)

tests/e2e/job-launch-lifecycle.test.ts starts `server start --foreground` with `npm_config_cache` inside its temp folder and removes that folder after stopping only the direct child. It may share this shape; it is not changed here.

## Decision points

None. No block/allow surface, no gate, no runtime decision is added or changed.

## Self-action

unbounded-self-action: n/a (closed). Test-only change; no src file, timer, retry or action in the product is added.

## Signal vs authority

No signal or authority surface. Nothing here decides, blocks or acts in the product.

## Multi-machine posture

Not applicable. Test-only; no state, sync or machine-specific path changes.

## Rollback cost

Revert the one test file. No data, migration or agent-installed file is involved.

## Seen before

Searched: leftover writer into a test folder removed after a server stop | ENOTEMPTY on conversation-graph-normal-cli-owned-boot | principal-coherence-teardown | correction-learning-servers-stopped
Found: correction-learning-servers-stopped (12 Dec 2026, landed on main in group #4660) — test servers left running while their folders were removed; principal-coherence-teardown (12 Dec 2026, built, not yet on main) — the same, for tests/integration/principal-coherence-signal.test.ts; this test's own earlier ENOTEMPTY failure on PR #4121 (29 Nov 2026)
Differs: those two stop an in-process AgentServer before removal; here the server is already stopped, and the leftover writer is a detached npm child the server started, so the fix removes that writer (npm offline) rather than adding a stop.

## Second-pass review

**Reviewer:** Scaling the Test Line, an independent session that wrote none of this change, 13 Dec 2026: CONCUR on 1354b951. Both launches use the same child environment; the assertions consume no npm metadata; the boot check starts asynchronously and its failure is handled with cached state or no update; execAsync passes no environment override, so the detached npm inherits offline mode; SafeFsExecutor keeps explicit retry settings. It cautioned that offline mode removes the registry wait but npm can still start late or write logs, so neither an immediate exit nor the racing writer is proven, and the retry backstop adds time inside the shared 120 s timeout; the header, release note and this record now say so (wording only, tree 8d617ce8). Source and diff check; Turns screens both boots and cleanup.

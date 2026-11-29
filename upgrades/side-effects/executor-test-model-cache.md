# Side-effects review: the fixer's confined checks may read the pinned test-model cache

## Summary
Tier 1: a revert fully undoes it, and it adds no state. Two source files and two test files change. The change widens a sandbox (`buildSandboxRuntimeSettings`) by one read-only path, so a second-pass review is used.

## What changes
- `src/feedback-factory/execute/executePolicy.ts`:
  - `ConfinementPaths.testModelCache?`. When set, it is added to `allowRead` and to `denyWrite`, and never to `allowWrite`.
  - `testModelCacheDir(home)` returns the default location from `embeddingCacheRoot()` in `tests/setup/real-embedding-cache.mjs`, `<home>/.cache/instar/test-embeddings-v1`. A parent `INSTAR_TEST_EMBEDDING_CACHE` is deliberately not honoured, because the path becomes a read grant inside the denied home. The executor passes this exact path to every check run instead.
- `src/feedback-factory/execute/FeedbackExecutorService.ts`: `confinementPaths()` sets `testModelCache`. The check runs (base, head, lint, related, baseline) also receive `INSTAR_TEST_EMBEDDING_CACHE` with the same path, so the setup and the sandbox can never disagree.

## Evidence for the cause
On 2026-11-29 at 13:07, attempt `feedback-66f8c06c…:a6` ended `gate:related-tests`.
- The saved `exec:check_failed_last` detail shows the throw in `cacheComplete` (`tests/setup/real-embedding-cache.mjs:23`), called from `real-embedding-model.globalSetup.ts:40`, then "Test Files no tests".
- `needsEmbeddingModel()` returns true for every `vitest related` run. A non-ENOENT read error (EPERM under the sandbox's home deny) is rethrown.
- The head check ran a named test file, so it skipped the model and passed.
- Following imports back from the changed file finds 13 related test files, so "no tests" was not a true empty set.

## Release note
The release note's `## Evidence` section was added after the pre-push gate asked for it. It restates the reproduction above and adds three observations, each from a recorded source:
- **The empty failure list:** the `execute:related-tests-failed` audit event for a6, which records `failures: []`, in `.instar/logs/feedback-triage.jsonl` at 21:07:59Z.
- **`numTotalTests: 0` and `success: true`:** a6's saved related report, `report.json` in the attempt's reports folder, moved to `state/feedback-factory/execute/trash` when the attempt ended.
- **The 11 passing test files:** the Mac Mini focused-run outputs, 13:41 to 13:45 PT on transfer commit 92e082f442: 2 + 3 + 3 unit files, 2 integration and 1 end-to-end, each `Test Files … passed`.

## Questions
1. **Over-block:** none added; this only narrows a block.
2. **Under-block:**
   - If the cache is missing or incomplete, preparation needs network access and writes, and still fails loudly in the sandbox. That is unchanged, and it is the honest result: a machine without the cache cannot run the real-model tests.
   - The canary does not yet probe a write into this folder; `denyWrite` covers it.
3. **Level of abstraction:** the sandbox policy is the single place that grants reads, so the grant goes there. The service supplies the path the same way it supplies the other paths.
4. **Signal vs authority:** no decision logic is added. It is a sandbox path list.
5. **Interactions:**
   - The session sandbox (`confinementPaths` is shared with the session spawn) can also read the cache. That is harmless: it holds four public model files whose checksums are pinned.
   - The canary's must-fail home probes target a nonce file at the top of home, not inside `.cache`, so they still fail.
   - `depsCache.ts` installs and the canary rehearsal keep their own environment and are unchanged.
6. **External surfaces:** none. Fixes that change source code can now pass this check and open pull requests, which still need the full CI floor before merge.
7. **Multi-machine posture:** machine-local by design. Each machine's executor reads its own home's cache.
8. **Rollback cost:** revert the commit.

## Second-pass review
**Reviewer:** independent fresh subagent (no author context, read-only). Verdict: CONCUR on `1367da598e`.
- It confirmed that the setup and the sandbox read the same path, because the service passes that path in the env and in `allowRead`.
- It confirmed that no canary must-fail probe is weakened, and that no existing exact-array test breaks.
- It confirmed that symlinks inside the cache still land in the denied home on macOS, because the sandbox checks real paths.
- It suggested refusing an override at or above the home folder. Its re-check of that version still found two gaps an operator-set override could open: the agent home, and a symlink. So the override is now ignored entirely, which closes both; nothing in the repo sets it.

On "never writable": the path is never in `allowWrite`, and `denyWrite` adds extra protection.

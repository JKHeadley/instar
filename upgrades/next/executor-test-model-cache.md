## What Changed

The automatic fixer's "related tests" check can now read the pinned test embedding-model cache. Every `vitest related` run first loads that model from `~/.cache/instar/test-embeddings-v1`, and the fixer's sandbox blocks reads from the home folder. The setup therefore failed before any test ran, and the check rejected the fix with "no tests". On 29 Nov this was the first attempt ever to reach that check, and it was rejected this way. Confined check runs now get that one folder as read-only, plus `INSTAR_TEST_EMBEDDING_CACHE` pointing at it. Writing to it stays blocked, and the rest of the home folder stays unreadable.

## What to Tell Your User

The automatic fixer can now finish checking a fix that changes source code. Before this, every such fix was rejected by a setup problem before its tests ever ran.

## Summary of New Capabilities

None. This is a fix to an existing check.

## Evidence

- **Reproduction (2026-11-29, Studio):** attempt `feedback-66f8c06c…:a6` ended `gate:related-tests` at 13:07 with an empty failure list.
  - Its related report showed `numTotalTests: 0` and `success: true`.
  - The saved check detail showed the throw in `cacheComplete` (`tests/setup/real-embedding-cache.mjs:23`), called from `real-embedding-model.globalSetup.ts:40`, followed by "Test Files no tests".
  - Following imports back from the changed source finds 13 related test files, so "no tests" was not a true empty set.
- **Before:** every confined `vitest related` run read-denied `~/.cache/instar/test-embeddings-v1`, so the global setup failed before any test ran.
- **After:** the confined check settings carry that folder in `allowRead` and `denyWrite`, and pass `INSTAR_TEST_EMBEDDING_CACHE` set to it. The new unit tests in `execute-units.test.ts` and `execute-service.test.ts` prove both. All 11 test files that touch the changed modules passed on the Mac Mini.

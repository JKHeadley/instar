<!-- bump: patch -->
<!-- internal-only -->

## What Changed

Local Verify can re-run a failed test file on its own when the file has nothing to do with the pull request under test. It decides that by following the file's imports. That walk now uses the TypeScript parser. It drops a link only when the parser shows it is a type that is erased before the test runs, such as `import('./types.js').X` in an annotation or a whole `import type` line. Every runtime import stays a link. A walk that cannot be sure now refuses the re-run instead of treating the file as unrelated. That covers an unreadable file, parser errors, a missing compiler, and any `import()` whose target is not a plain string literal. A test that runs code without importing it is treated as related to the change, and so is any test helper it uses. That means starting the built output or another process, or naming a changed file. The verifier fingerprint is unchanged: the new walk is a separate function.

## Evidence

On 13 Dec two PR verifies of #4680 lost full runs to tests the change did not affect. On main 8f03ec70, `tests/unit/job-portable-bundle.test.ts` reached the changed `src/core/types.ts` only through inline `import('./types.js')` type annotations in `src/core/Config.ts` and `src/core/MachineIdentity.ts`. With the parser walk it no longer does. `tests/e2e/job-launch-lifecycle.test.ts` starts `dist/cli.js`, so it is still treated as related. Tests: `tests/unit/localVerify/runtimeImportGraph.test.ts` (the parser cases on both sides, the computed-target and parse-error refusals, and the runtime-reach rules) and new cases in `tests/unit/localVerify/orchestrator.test.ts`.

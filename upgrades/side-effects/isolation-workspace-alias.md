# Side-Effects Review — isolation re-run walk: follow the test runner's aliases, refuse unaliased workspace packages

**Version / slug:** `isolation-workspace-alias`
**Date:** `2026-12-13`
**Author:** `Echo (Version Compatibility)`
**Second-pass reviewer:** `Increasing Throughput (found the gap), non-author — HOLD 20:10 on the first version; CONCUR 20:18 on the revision acdce027`
**Change class:** correction — corrects: observed: on 13 Dec 2026 Throughput (b6686f23) found that the isolation walk follows only relative specifiers, so tests/unit/threadline-core/pair-tools.test.ts and approval-page-pairing.test.ts, which import '@sagemindai/threadline-core' (aliased by vitest.config.ts to packages/threadline-core/src/index.ts), never reach the package's changed source and could be judged unrelated — surface: Local Verify's isolation re-run eligibility on PR verifies

## Summary of the change

A new change stacked on car 1 (the runtime walk, tree 3c4c9c1f), ordered by the Chief at 20:03:38 and 20:05:54. Tier 1: one file of logic plus its test file; a revert undoes it completely; no state, config, route or migration.

- `src/localVerify/runtimeImportGraph.ts` (revision 1, on Throughput's hold 20:10 and the Chief's ruling 20:10:58): a non-relative specifier is no longer skipped blindly.
  - `LANE_ALIASES` mirrors each lane's `resolve.alias` exactly, and a unit test pins it to the config texts: unit (`tests/unit/`, `tests/real-world-state/`) and e2e (`tests/e2e/`) alias `@sagemindai/threadline-core` → `packages/threadline-core/src/index.ts` and the bare `supertest` → `tests/setup/supertest-with-retry.ts`; integration (`tests/integration/`) aliases only `supertest`. The lane comes from the root test's path, as the configs' `include` lists choose it; a path no lane claims gets no aliases; roots in two lanes get only the aliases both share.
  - An exact alias is followed to its target in the file's own checkout (the nearest directory holding `vitest.config.ts`) and on through relative imports. A missing target refuses.
  - The supertest wrapper is an exact alias of the bare name only: the wrapper's own `supertest/index.js` is the external package and is not followed (the first version refused it as an alias subpath: that would have made every one of the 1,043 tracked tests that import supertest ineligible).
  - A workspace package (`packages/*/package.json` `name`) the lane does not alias: the exact name declared in the root `package.json` at a registry version (`0.1.0`) is the installed package from node_modules, not this checkout's source, so it is external (the integration lane's threadline-core). Any subpath of a workspace package, and a workspace package declared as `file:`/`link:`/`workspace:` or not declared (today `threadline-mcp`, `instar-witness`), refuses.
  - `node:` builtins and packages outside the checkout are still not followed; a file outside any checkout follows no bare specifier. Caches last one walk.
- Test: the lane pin over the three configs and the wrapper's alias file; the REAL wrapper reached from a real unit, integration and e2e test, its `supertest/index.js` not followed; a real integration test that reaches `src/threadline/` is not refused and does not reach the package source; the two threadline-core unit tests reach `packages/threadline-core/src/index.ts`; fixture cases for each follow, external and refuse branch.

## Decision-point inventory

- Isolation re-run eligibility (`ineligibleFor`, PR verifies only): **modify**, toward refusal only. A test that imports a workspace package now either reaches its source (and so is related to a change there) or refuses. Nothing that was related or refused before becomes eligible.

## Proof run (on the Studio, without the test runner)

The changed module was transpiled alone (its one local import stubbed; the compiler is passed in) and the new describe block was run against it with a minimal stand-in for the runner (describe/it/expect): 9 passed, 0 failed. Both changed files parse with no diagnostics. The stand-in caught a real syntax error in my first draft of the block (an apostrophe in a title), fixed.
- All 1,057 tracked test files that import `supertest` or `@sagemindai/threadline-core` were walked: unit 65 clean, 32 refused; integration 130 clean, 413 refused; e2e 15 clean, 402 refused. Every refusal is car 1's existing reason (846 computed `import()` targets, 1 relative `dist` import); none comes from this change.
- The car-1 tests earlier in the file and the full unit file have not run here (the Studio refuses the runner); the screen is Turns'.

## 1. Over-block
A test whose graph imports a workspace package subpath, or an undeclared/linked workspace package, is refused. The 1,057-file walk found none. A future one is refused until an alias is added or the dependency is declared at a registry version, which is the safe default.

## 2. Under-block
An alias added to `vitest.config.ts` without updating `TEST_ALIASES` fails the pin test. The lane table covers the three lanes whose configs alias anything; the contract lane and any unclaimed path get no aliases (refuse or external, never followed blindly). A registry-installed package's own content is outside the checkout, as before. A package-internal bare import inside `packages/threadline-core/src` of another workspace package would refuse (none today).

Two limits Throughput named in its CONCUR (20:18), both outside today's call shape: (a) roots in two lanes get only the aliases both share, but the orchestrator walks one file per call, so this does not arise today; (b) the external judgement for a workspace package declared at a registry version assumes the install comes from the lockfile (0.1.0 is locked); a local `npm link` overriding it in a run checkout would make the installed copy this checkout's source. Run checkouts are installed from the lockfile.

## 3. Level-of-abstraction fit
The walk is the one place that decides reach; the alias table sits next to it. Parsing `vitest.config.ts` at run time would need to execute it; a pinned table with a test is simpler and exact.

## 4. Signal vs authority
No new authority. The change only makes the existing refusal path fire where reach cannot be proven, and adds edges where it can.

## 5. Interactions
Car 1's `ineligibleFor` handles the throw (`import-scan-failed`). `localImportGraph` (vh3 fingerprint) is untouched. The supertest alias adds one test-side helper to graphs; `testSideRuntimeReach` reads it like any helper.

## 6. External surfaces
None beyond Local Verify's eligibility log lines.

## 7. Multi-machine posture
Machine-local by design: each machine's verifier walks its own run checkout.

## 8. Rollback cost
Revert the commit. No state.

## Seen before

Searched: workspace package alias import walk | threadline-core alias vitest | isolation walk package specifier not followed (seen-before.mjs: chat, memory, rulings, handoffs, merged and open changes, failure log; chat PARTIAL, three peers did not answer)
Found: 2026-12-13 ruling chief-hold-reviews.log:2588 (Small Failures, VC and ODC: the workspace-alias gap is real and pre-existing on main, relative imports only in both walks); 2026-10-19 merged 7a61a892eb (fix(test-config): the push gate's unit shards need the threadline-core alias); 2026-10-20 merged #2216 0c02876ce2 (threadline-core missing devDependency); 2026-08-03 memory instarconfig-census-must-walk-type-graph.md (a type-graph walk undercounts a census)
Differs: The 13 Dec ruling records this gap and orders this change. 7a61a892eb and #2216 made the TEST RUNNER resolve threadline-core (the alias in the push config, the declared devDependency); neither taught any import walk about the alias, which is this change. The 3 Aug memory is about counting InstarConfig's type surface, not re-run eligibility. No earlier change made the isolation walk follow the runner's aliases or refuse an unprovable workspace import.
Found (this change's own first version): 2026-12-13 20:10, Throughput's HOLD on 15663369: a blanket alias-subpath refusal refused the real supertest wrapper's own supertest/index.js (1,043 tracked tests import supertest), and the record wrongly said isolation re-runs are unit-lane only. Class: a rule that touches an import kind is run against every real file of that kind before hand-in, not only fixtures; this revision walked all 1,057.

## Proportion
Tier 1, 2 files of code and test. One revision (the Chief's one-revision cap) after Throughput's hold; no commit attempts yet.

## Second-pass review

Reviewer: Increasing Throughput, 13 Dec 2026 20:18 PT, CONCUR on acdce027 over 3c4c9c1f, for the current single-test isolation call and locked install. It reproduced both threadline walks (13 and 14 files including the local index), the real supertest wrapper from unit, integration and e2e, and the integration route reaching src/threadline without the local index; all 20 import probes passed across four path prefixes, including refusals for workspace subpaths and unaliased packages. It checked the lane configs, the registry lock for 0.1.0, the trace hash and the record-only base difference. Independent transpiled probes only. The first version drew a HOLD at 20:10 (the real wrapper's supertest/index.js refused); this is the one revision.

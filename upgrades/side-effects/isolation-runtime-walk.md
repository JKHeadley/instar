# Side-Effects Review — isolation re-run walk: parser-proven type edges, fail-closed scans, runtime reach

**Version / slug:** `isolation-runtime-walk`
**Date:** `2026-12-13`
**Author:** `Echo (Version Compatibility)`
**Second-pass reviewer:** `Small Failures (owner of the flaky-test class fix), non-author`
**Change class:** correction — corrects: observed: two PR verifies of #4680 on 13 Dec 2026 lost full runs to failed files refused a solo re-run as related-to-change through a type-only edge (src/core/Config.ts and src/core/MachineIdentity.ts inline import('./types.js') types), and the isolation walk read a thrown import scan as an empty, unrelated graph — surface: Local Verify's isolation re-run eligibility on PR verifies

## Summary of the change

Car 1 of the flaky-test class fix (proposal `.instar/state/handoffs/small-failures-big-delays/flaky-class-fix-proposal.md`, revisions 3 to 8; Chief GO 15:37:20 PT; ODC, Throughput and Momentum CONCUR on the design). Tier 1: a revert undoes it completely, with no state, config or migration.

- **New `src/localVerify/runtimeImportGraph.ts`.** `runtimeImportGraph(roots)` walks relative imports using the TypeScript parser. It skips an edge only for an `ImportTypeNode` (`import('./x').Y` or `typeof import('./x')` in a type position) or a statement the parser marks `isTypeOnly`. Every other reference is an edge: value and mixed imports, side-effect imports, `export *` and named re-exports, `import = require`, `require()`, and every `import()` call. A `.json` file is reached as a leaf and is not parsed. It throws (refuses) on an unreadable file and on parse diagnostics. It also throws on every `import()`/`require()` whose target is not a plain string literal. A draft that proved a fixed `new URL('<relative literal>', import.meta.url)` was removed on Momentum's hold (136be3b7) and the Chief's ruling (16:57:15): a const URL's `pathname` can be changed before the import, and a shadowed `URL` constructor is trusted by name. Negative tests cover both. It also throws when no compiler can be loaded: the compiler comes from the run checkout first (`loadTypescript`, as skipRatchet does). Parsed specifiers are cached by path plus content hash. `opaqueRuntimeReach` and `testSideRuntimeReach` cover runtime reach the walk cannot see in test-side files, meaning the failed test and every `tests/` helper in its graph. Those are a `dist` path segment (quoted alone or followed by a slash, comments included), `cli.js`, a spawn-family call in a file that loads `child_process` (or any `execa`), and a changed file named by path or file name. Two draft patterns were removed after measuring, and the reviewers accepted that: a `bin/` path matched `/usr/bin/env` and `/bin/bash` in 1,044 files, and the repo has no `bin/` folder. A quoted `src/...ts` string matched 612 tests that read source as text. Running a src file needs a spawn, which is caught, and reading a changed one is caught by its name.
- **Review fixes (Small Failures, 16:05 PT).** (1) A relative import that resolves to no file now throws (an unknown edge). Before, it was skipped. (2) Every graph file, src included, counts as a reach when it names a changed file that is not a code module (a `.sh`, template, `.md` or `.json`). Test-side files are checked against all the rules.
- **`orchestrator.ts` `ineligibleFor`.** The import scan is called through the seam. A throw now logs `import-scan-failed` and the file is ineligible. Before, a throw became `graph = []`, so the file was "plain" and re-run. When no import edge reaches the change, the new `runtimeReach` seam is asked. A hit logs `isolation-runtime-reach` and the file goes through the existing import-related rule, so it needs main evidence and three passes, or is refused. A throw or a missing seam refuses. Everything after that point is unchanged.
- **`orchestratorSeams.ts`.** `importGraph` now calls `runtimeImportGraph`, not `localImportGraph`. The new seam `runtimeReach` calls `testSideRuntimeReach`.
- **Untouched:** `verifierVersion.ts` and `localImportGraph` (the vh3 fingerprint walk), the edits-the-file guard at the top of `ineligibleFor`, `importRelatedEligibility`, `decideIsolationRerun`, budgets and pass counts. Gap Fixes is changing `verifierVersion.ts:47` in a separate car; the two do not touch the same lines.

## Decision-point inventory

- Isolation re-run eligibility (`ineligibleFor`, PR verifies only): **modify**. Type-only edges no longer make a file related. A scan that throws, or a runtime reach, now makes it related or refused, where before it was plain.

## Walk proof on main 8f03ec70 (car N #4680's six src files)

| failed file | changed files reached, old walk | changed files reached, new walk | graph old → new |
|---|---|---|---|
| tests/unit/job-portable-bundle.test.ts | src/core/types.ts | none | 69 → 64 |
| tests/e2e/job-launch-lifecycle.test.ts | src/core/types.ts | none by import; **runtime reach: built-output** (line 50 `path.join(ROOT, 'dist', 'cli.js')`), so still related | 40 → 34 |

The six car N files are types.ts, failureEvidence.ts, CiFailurePoller.ts, FailureLedger.ts, LandedFixRecorder.ts and AgentServer.ts.

- **Dropped, both files:** `src/core/types.ts`, plus `src/core/upgradeAnnouncement.ts`, `src/messaging/NotificationPreferences.ts`, `src/messaging/NotificationSelectivityGate.ts`, `src/messaging/QuietNotificationStore.ts` and `src/messaging/notificationCategories.ts`. The last five were reached only through inline `import('...')` types inside types.ts, for example `selectivity?: import('../messaging/NotificationSelectivityGate.js').SelectivityConfig` (types.ts:6827).
- **Added, job-portable-bundle:** `src/providers/adapters/gemini-cli/models.ts`. The old pattern `TYPE_ONLY_IMPORT` is lazy: in `src/core/ModelTierEscalation.ts`, the match starting at `export type SwapCapability = ...` (line 74) runs on to line 193 and erases the real `import { KNOWN_GEMINI_MODELS } from '../providers/adapters/gemini-cli/models.js'`. The parser keeps that import. Finding more edges is the safe direction.
- **The M5 loss:** with car 1 alone, the file is not import-related to car N, so a failure there would get one plain solo re-run. **The Studio loss:** the file starts the built server, so it stays related. Its afterAll hook failure stays ineligible, because hooks are excluded until car 2 or later; Small Failures revision 3. So car 1 makes the M5 loss newly eligible, and the Studio loss stays a failure.

## Measured over every test file on main 8f03ec70, with car N's change set

Same revision (8f03ec70), same changed paths (car N's six src files) and every tracked `tests/**/*.test.ts` file (6,650), with the code as committed. "Refused" means `ineligibleFor` would mark the file ineligible on that PR verify. "Plain" means a failure there would get a solo re-run.

| | old walk | new walk |
|---|---|---|
| refused (related, or scan failed) | 3,799 | 2,069 |
| plain | 2,851 | 4,581 |

**Cost: previously plain files that lose eligibility: 384 of 2,851 (13.5%)**, measured on tree 62eba3ea. The 16:57 revision removed the fixed-URL proof. That form appears in one src file (`src/server/GraphOwnerMemberLossAction.ts`), which 9 tests reach. They were counted as computed-target scans in the first measurement, before the proof existed. So the revision adds at most 9 to this count (at most 393 of 2,851, 13.8%), and changes nothing else.

| cause | files |
|---|---|
| spawns a process (child_process or execa in the test or a reached test helper) | 242 |
| names the built output (`dist`) | 75 |
| names a changed file | 32 |
| names `cli.js` | 2 |
| scan cannot be proven (the test or a helper has its own computed `import()`, or a relative import that resolves to no file) | 33 |

All but 33 of these are the runtime-reach rules working as designed: those tests can run changed code without importing it. 7 of all runtime-reach hits matched only in a comment.

**Gain: previously refused files that become plain: 2,114 of 3,799.** Almost all of them reached car N only through type-only edges into `src/core/types.ts`.

**By lane (refused, old → new):** unit 2,122 → 769; integration 972 → 680; e2e 704 → 619.

**Computed-target scans:** 1,261 tests refuse because a computed `import()` the parser cannot prove is in their graph. 1,176 of them reach it through `src/server/needsRoutes.ts` (dashboard model loads from an injectable directory), 33 through `src/localVerify/localVerifyWiring.ts` and 12 through `src/tunnel/LocaltunnelProvider.ts`. The rest are tests with their own computed import. Nearly all of these were already refused by the old walk, so the plain loss above counts only 33. Making the dashboard loads provable is the lever for a later car.

## 1. Over-block

The new refusals are a test whose graph contains a computed `import()` target, and a test-side file that mentions `dist/` or `cli.js` only in a comment or a fixture string. That costs rescues that used to happen, and the counts are above. Both are deliberate. The reviewers chose fail-closed ("a mistake costs a re-run, never hides a failure"; Small Failures revision 6 asks that a comment-only `dist` mention also refuse), and Momentum's condition is that a computed target refuses. Revision 8 withdrew reviewed target annotations, and the Chief's 16:57:15 ruling removed the fixed-URL proof as well, so every computed target refuses: `needsRoutes.ts:443` and `localVerifyWiring.ts:549` take overrides, so a listed default file proves nothing. Its main reach is `src/server/needsRoutes.ts`, whose dashboard model loads use an injectable directory. That keeps 1,176 tests refused, though nearly all were refused before as well; see the measurement. A file that names a changed file's basename, for example `types.ts`, counts as a reach even when it means another file of that name. That is fail-closed too.

## 2. Under-block

- A test reaching changed code by a route the text rules do not name still reads as unrelated. Examples are a path assembled from variables, a worker started through a library other than `child_process` or `execa`, or a file read through a non-test helper in `src/`. That gap was already there before this change. This change narrows it and does not claim to close it.
- `src/` files are not checked for runtime reach. They start processes as their job, and their own import edges are already walked.
- A relative specifier that resolves to no file (a `.json` or asset) is not an edge, as in the old walk.

## 3. Level-of-abstraction fit

The decision stays where it was: `ineligibleFor` in the orchestrator, fed by the import scan seam. The walk gets its own module, separate from the fingerprint walk. The fingerprint must stay stable, and Gap Fixes owns its pattern fix. The runtime-reach check is a seam, so the fakes in the unit tests stay pure, and a missing seam refuses.

## 4. Signal vs authority compliance

The isolation re-run is already an authority: it can turn a failed run green. This change only removes edges the parser proves are erased. Every new uncertainty (a throw, an unseen runtime reach, a missing seam) moves toward refusing, which is the safe side of that authority. The brittle text rules can only add refusals, never grant a re-run.

## 5. Interactions

- **Import-related rule (`importRelatedRerun`):** a runtime-reach file is routed into it exactly like an import-related file, so main evidence plus three by-name passes still clears it.
- **Named-flake retry and budgets:** unchanged. `decideIsolationRerun` still refuses the whole lane when any failed file is ineligible. Small Failures left that as is in revision 1.
- **Borrowed lanes and peers:** the classification runs on the coordinator in `ineligibleFor` only.
- **Gap Fixes' verifierVersion.ts:47 car:** separate lines. One joint install is proposed, so pending records re-verify once.

## 6. External surfaces

- Two new run-log events, `import-scan-failed` and `isolation-runtime-reach`.
- The isolation decision now needs the TypeScript compiler in the run checkout. Every verify runs `npm ci` there first, and skipRatchet already depends on that. If the compiler is missing, the file refuses.
- The verify record shape is unchanged.

## 7. Multi-machine posture

Machine-local by design. The walk reads the run checkout on whichever machine runs the verify, and every machine runs the same code. It has no state and no cross-machine data. The parse cache is per process.

## 8. Rollback cost

A revert of this commit. There is no state, config or migration. Installing it, like any change to a file in the verifier graph, voids pending verify records once (a re-verify). A joint install with Gap Fixes' car limits that to one.

## Conclusion

Car 1 is ready for Small Failures' review against revisions 3 to 6, then a solo Mini screen through Turns. It changes the verifier, so it does not ride in a group.

## Seen before

Searched: isolation re-run refused import related type import | flaky test not re-run related to change | import graph type only import false edge (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-12-13 ruling the Chief ruling log (flaky class-fix PROPOSAL 15:40 (4 h early): both #4680 losses were PR verifies refused as…); 2026-12-13 open PR #4684 (group: four verified changes (claim arbiter keeps neither clauses; lease and speaker trut…); 2026-08-03 memory instarconfig-census-must-walk-type-graph.md (A line-range census of the InstarConfig body undercounts its type surface ~4x — and walki…); 2026-11-29 chat a conversation (…limit on AI helpers is built and checked. All its tests pass (about 400 cases across thr…)
Differs: The 13 Dec ruling is this change's own proposal. #4684 is a group of unrelated changes (claim arbiter, lease and speaker) and touches none of this change's files. The 3 Aug memory is about counting InstarConfig's type surface for a census, not about import edges for re-runs. The 29 Nov conversation is about a helper limit. No earlier change made the isolation walk tell type edges from runtime edges or refuse on a failed scan; the import-related rule (docs/specs/local-verify-import-related-rerun.md) added the main-evidence path this change routes into.
Found (base drift): 2026-12-13, the Mini pre-push smoke refused car 1 on 7602e3f3: runtimeImportGraph.test.ts line 66 asserted the old walk's gap, which #4688 (5c5faa02) fixed after the 8f03ec70 screen base; corrected to current behaviour (blob 824a6145, toContain). Class: a re-parent across a landing that touches the modules a change's tests call re-runs those tests on the new base (Chief 19:10:27).

## Second-pass review (if required)

**Reviewer:** Small Failures (owner of the flaky-test class fix; wrote none of this code), 13 Dec 2026 16:17 PT: CONCUR on car 1 (tree 62eba3ea on 8f03ec70) against proposal revisions 3-8 and my two review fixes: type references erased by the parser are not runtime edges; every other import(), require() and unproven computed target refuses; an unresolved relative import, a parse diagnostic or a missing seam refuses; a test or helper that runs built output, a runnable entry or a spawned process, or any graph file naming a changed non-module file, counts as reaching the change; localVerifyWiring, needsRoutes and verifierVersion unchanged. Cost on 8f03ec70 with car N's six paths: 384 of 2,851 previously plain files lose eligibility; 2,114 of 3,799 previously refused gain it. Neither #4680 loss is claimed rescued: the M5 file becomes at most eligible; job-launch-lifecycle stays related. (message 5267acce)

**Reviewer:** Momentum (non-author), 13 Dec 2026 16:58 PT: CONCUR on revision 78e6f920 (every computed import target refuses; the fixed-URL proof removed) after its hold on the mutable URL and the shadowed constructor.

**Reviewer:** Small Failures and Momentum (non-authors), 13 Dec 2026 about 17:26 and 17:27 PT: CONCUR on the test-only correction (orchestrator.test.ts blob 5cbbab3f: a throwing import scan refuses, as car 1's design says; no other test asserts the old behaviour), Chief YES 17:25:53.

**Reviewer:** Small Failures (non-author), 13 Dec 2026 19:11 PT: CONCUR on car 1's assertion correction (runtimeImportGraph.test.ts blob 824a6145 replacing 8c7a7a5c, tree 4fa13ebc on 573ac0e2): the only change is line 66, not.toContain('src/y.ts') to toContain('src/y.ts') for localImportGraph. Read against main 7602e3f3: verifierVersion.ts:53 TYPE_ONLY_IMPORT now needs '{' or '*' after 'export type', so 'export type Alias = string;' is not stripped and the old walk keeps ./y.js; the new assertion states current main's behaviour. The specs (['./y.js']) and reach (['src/y.ts']) assertions are unchanged; no other file differs.

**Reviewer:** Project Momentum (non-author), 13 Dec 2026 19:10 PT: CONCUR on 8c7a7a5c to 824a6145. I checked #4688 and current main 7602e3f3. The bounded type-only pattern preserves the real import following an exported type alias. Requiring src/y.ts in the old walk is correct. Both independent parser and reach assertions remain intact. Test only, no docs/audits. Chief allowed the test-only fix tonight, 19:10:27.

## Evidence pointers

- Proposal and revisions: `.instar/state/handoffs/small-failures-big-delays/flaky-class-fix-proposal.md`.
- Walk proof and measurement scripts were run on main 8f03ec70 with the new and old walks.

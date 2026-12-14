# Side effects: group-vc-car1-isolation-0d5e1dc5 (group carrier, one member)

This record adds no code. It carries one already-reviewed change, car 1 of the flaky-test class fix, landed on its own as the Chief ordered: it changes the verifier, so it does not ride with other changes. The member keeps its own side-effects record (`upgrades/side-effects/isolation-runtime-walk.md`), with its own change class, review and rollback.

**Change class:** correction — corrects: observed: two PR verifies of #4680 on 13 Dec 2026 lost full runs to failed files refused a solo re-run through a type-only edge, and the publisher needs one group record and one trace that covers every changed src and test file — surface: the combined tree only, the member keeps its own record

## Members

- Isolation re-run walk (`isolation-runtime-walk`): Local Verify's choice of which failed test files may get a solo re-run on a PR verify now uses the TypeScript parser. It drops only edges the parser proves are types, refuses whatever it cannot prove, and treats tests that run code without importing it as related to the change.

## What changes for users

Nothing beyond what the member describes in its own side-effects record.

## Member trees in this union

Originally built and reviewed on main 8f03ec70. Current build parent: main 0d5e1dc5 (after #4690, without group 41); its own test files and every test file importing a changed module are re-run on this tree on the Mini before publish (earlier screens 1070/1073 were over group 41 and do not count for this tree). The code equals the member's reviewed tree 62eba3ea, with two record-check fixes made after that review: `resolveSpecifier` uses `fs.statSync(..., { throwIfNoEntry: false })` instead of a catch (any other stat error now throws, so the walk refuses), and the new test file's cleanup uses `SafeFsExecutor.safeRmSync`. After Momentum's hold on 89700c06 (136be3b7) and the Chief's ruling (16:57:15), the fixed-URL proof was removed: every computed `import()` target now refuses, with negative tests for a const URL whose pathname is changed and for a shadowed `URL` constructor. Momentum, 13 Dec 2026 16:58 PT: CONCUR on the revised runtimeImportGraph.ts (blob 35df2246) and its test (8c7a7a5c), the only src/tests change from 89700c06; both URL cases refuse and have negative tests; the hold is lifted for this exact code; a fresh green screen and car 1 landing are still required before car 2 is admitted.

Screen 1049 on revised tree 78e6f920 was red on one test, `orchestrator.test.ts` 'an import scan that throws leaves the file plain (unchanged)'. It was a pre-car-1 test asserting the old behaviour that this car's reviewed design replaces: a throwing scan now refuses, which the car's own test 'an import scan that throws refuses' already asserts. The Chief (13 Dec 2026 17:25:53 PT) allowed one test-only correction. That test now expects failure, no solo re-run and an `import-scan-failed` line, with no src change. No other test asserts the old behaviour: a search of the test names and every thrown-scan case found none, and 1049 had this as its only failure out of 16,408 unit tests.

## Interaction between members

One member, so none. It is installed together with Gap Fixes' verifierVersion change (worktree verifier-type-import), because both change the verifier; the two edit different files.

## Seen before

Searched: group carrier one member | solo car group record (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-12-13, group-32 (one change) record on main, the same shape; 2026-12-13 lesson that a car alone still needs a group record
Differs: a verifier-changing car screened alone, with a joint install alongside a second verifier car.
Found (base drift): 2026-12-13, the Mini pre-push smoke refused car 1 on 7602e3f3: runtimeImportGraph.test.ts line 66 asserted the old walk's gap, which #4688 (5c5faa02) fixed after the 8f03ec70 screen base; corrected to current behaviour (blob 824a6145, toContain). Class: a re-parent across a landing that touches the modules a change's tests call re-runs those tests on the new base (Chief 19:10:27).

## Second-pass review

**Reviewer:** Small Failures (owner of the flaky-test class fix; wrote none of this code), 13 Dec 2026 16:17 PT: CONCUR on car 1 (tree 62eba3ea on 8f03ec70) against proposal revisions 3-8 and the two review fixes (message 5267acce). Solo screen via Turns, as the Chief ordered.

**Reviewer:** Momentum (non-author), 13 Dec 2026 16:58 PT: CONCUR on revision 78e6f920 (every computed import target refuses; the fixed-URL proof removed) after its hold on the mutable URL and the shadowed constructor.

**Reviewer:** Small Failures and Momentum (non-authors), 13 Dec 2026 about 17:26 and 17:27 PT: CONCUR on the test-only correction (orchestrator.test.ts blob 5cbbab3f: a throwing import scan refuses, as car 1's design says; no other test asserts the old behaviour), Chief YES 17:25:53.

**Reviewer:** Small Failures (non-author), 13 Dec 2026 19:11 PT: CONCUR on car 1's assertion correction (runtimeImportGraph.test.ts blob 824a6145 replacing 8c7a7a5c, tree 4fa13ebc on 573ac0e2): the only change is line 66, not.toContain('src/y.ts') to toContain('src/y.ts') for localImportGraph. Read against main 7602e3f3: verifierVersion.ts:53 TYPE_ONLY_IMPORT now needs '{' or '*' after 'export type', so 'export type Alias = string;' is not stripped and the old walk keeps ./y.js; the new assertion states current main's behaviour. The specs (['./y.js']) and reach (['src/y.ts']) assertions are unchanged; no other file differs.

**Reviewer:** Project Momentum (non-author), 13 Dec 2026 19:10 PT: CONCUR on 8c7a7a5c to 824a6145. I checked #4688 and current main 7602e3f3. The bounded type-only pattern preserves the real import following an exported type alias. Requiring src/y.ts in the old walk is correct. Both independent parser and reach assertions remain intact. Test only, no docs/audits. Chief allowed the test-only fix tonight, 19:10:27.

## Class-Closure Declaration

No new class: this record adds no code; the member carries its own declarations.

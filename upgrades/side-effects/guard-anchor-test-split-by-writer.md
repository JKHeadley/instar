# Side-Effects Review — the guard anchor test is split into one file per writer

**Version / slug:** `guard-anchor-test-split-by-writer`
**Date:** `2026-12-13`
**Author:** `Gap Fixes Go Live (echo)`
**Second-pass reviewer:** see the Second-pass review section

**Change class:** no-behaviour-change — tests only: the slowest unit test file is split by guard writer into three files with a shared helper, so its cases can run in separate workers; no guard, product or test-selection code changes

## Summary of the change

`tests/unit/dangerous-command-guard-anchor.test.ts` (493 lines, 251 to 310 seconds in six Studio timing reports, the slowest unit file) is split into:

- `tests/helpers/dangerousCommandGuardAnchorCases.ts`: the command parts, the three case tables (always refused, refused at level 1, now allowed), the fixture builder `createGuardFixture(writers)`, `registerWriterSuite(ctx, writer)` holding every per-writer case, and `registerSharedChecks(ctx)` holding the checks that look across all writers or at shared source.
- `tests/unit/dangerous-command-guard-anchor-init.test.ts`, `...-updated.test.ts`, `...-template.test.ts`: each builds its own fixture in its own temp root and registers one writer's suite. The template file's fixture writes all three guards and also registers the shared checks, which therefore run once, as before.

The test bodies were moved by a script from the original text, not retyped. The only rewrites are `run(`, `scripts[` and `dir` becoming the fixture's `ctx.run(`, `ctx.scripts[` and `ctx.dir`, and the per-writer loops becoming one writer per call. Describe and test titles are the same as the single file produced, writer by writer. Every fixture runs the same setup as before (config, then `refreshHooksAndSettings`), so every writer sees the same agent home it did.

## Decision-point inventory

None. No product decision point is touched.

## 1. Over-block

None. No code under test changes.

## 2. Under-block

- No case is dropped. The per-writer cases run once per writer, as before, and the shared checks run once.
- The level-2 test rewrites its own fixture's config file, as it did before. It can no longer race the other writers, because each file has its own temp root.

## 3. Level-of-abstraction fit

Right layer: the cost is a single file holding one worker. Splitting by writer is the natural seam, because each writer's cases are independent.

## 4. Signal vs authority compliance

Not applicable: tests only.

## 5. Interactions

- Three workers run the guard at the same time instead of one. Each spawns about as many shell calls as before, in its own temp root. This is the contention the proof rule measures. A matched baseline run and split run on the Mini decide whether it lands.
- The test runner does not collect the helper as a test file, because it is not named `*.test.ts`.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not applicable: test files only.

**Status surfaces:** none changed.

## 8. Rollback cost

One revert.

## Conclusion

A test-only split along the writer seam, which lands only on a measured elapsed-time gain under the proof rule.

## Seen before

Searched: test file split or speed side-effects records (split, shard, test-speed) | the guard anchor test's own record (records on main, 2026-12-13)
Found: 2026-12-11, graph-custody-test-speed (one slow test stopped waiting on real drive flushes); 2026-04-19, ci-shard-unit-tests (unit tests spread over four CI runners); 2026-12-13, dangerous-guard-anchor (the change that added this test file)
Differs: splits one slow file along its own writer seam, so the existing workers share it; no wait is removed and no runner is added.

## Second-pass review


**Throughput hold, 13 Dec 2026 15:47 PT, fixed in this tree.** The scripted rename of `run(` to `ctx.run(` also matched `subprocess.run(` inside a Python test input, changing that case's command text and its test title in all three writers. The literal is restored exactly. Every moved line was then checked both ways against the original. Each rewritten line maps back to an original line once `ctx.` is removed, except the new fixture setup. Each original line is present, except: the constants and tables, which gained `export`; the old setup, which is now the fixture builder; the `describe.each` header, which is now one describe per writer; and two section-divider comments.

**Reviewer:** Increasing Throughput, an independent session that wrote none of this change, 13 Dec 2026 15:48 PT: CONCUR on the repaired split (its only change from the held tree restores subprocess.run in the Python input): each writer registers once with its own root and cleanup; the template file builds all three and runs the shared checks once; the tables, the refusal and pass checks and the real shell calls are preserved; no product change. Lands only on the matched Mini pair, measured including the added setup cost: (added when known).

## Evidence pointers

- Assigned by the Chief, 13 Dec 2026 15:41 PT, from Throughput's shortlist (the unit lane is the longest on the M5: 1463, 1390 and 1549 seconds in the last three passes).
- Proof rule (Throughput): one baseline and one matched Mini screen with the same parent, workers, companion unit files and other lane load; the wall time, the sum of file durations and the test identities, including parameter values, are compared; if elapsed time does not improve or contention rises, the split is dropped.
- Local checks on the Studio (no vitest there): all four files parse; the script that generated them asserts every structural boundary of the original.
- Matched pair (Turns, Mini, 14 Dec 2026 03:13-03:18 PT, on main 4d39a70b, one checkout, 2 unit workers, bars set before the run): 742 of 742 passed on both sides with identical test names; wall time 154.9 s to 108.3 s (ratio 0.70, bar 0.75); summed file seconds 153.2 s to 160.8 s (ratio 1.05, bar 1.15). All four bars hold.

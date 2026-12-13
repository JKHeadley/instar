# Side-Effects Review — Ratchet on fixed real-time waits in tests

**Version / slug:** `test-fixed-wait-ratchet`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: new tests keep adding fixed sleeps that lose races with the clock on a loaded machine and force main-run retries — surface: one unit test plus its per-file baseline under tests/unit`

Tier 1, test-only change. The test has been written but not run by the author; the coordinator owns the test slots.

## Summary of the change

A new unit test, `tests/unit/test-fixed-wait-ratchet.test.ts`, reads every `.test.ts` file under `tests/` (except `tests/fixtures/` and itself) and counts lines holding a fixed real-time wait: a promise-wrapped `setTimeout(<name>, <number>)` or `setTimeout(() => resolve(...), <number>)`, or a bare `sleep(<number>)` / `delay(<number>)` call, with the number at least 50 ms. Comment lines, lines marked `fixed-wait-ok:`, and lines on or within three lines under a `while (`, `for (` or `do {` header are skipped. The per-file counts are compared with `tests/unit/test-fixed-wait-ratchet.baseline.json`, generated from origin/main (552 waits in 224 files). A file above its baseline, or a new file with any count, fails with a message naming the file, its count and its baseline.

## Decision-point inventory

- `countFixedWaits` (new, test-only) — add — decides which test lines count as fixed waits.
- Baseline comparison (new, test-only) — add — fails the test when a file's count grows.

## 1. Over-block

A harmless new fixed wait (for example a deliberate idle gap in a timing test) fails the test. The author can mark the line with `// fixed-wait-ok: <reason>` or wait on the condition instead. A poll tick of 50 ms or more written more than three lines under its loop header is counted; moving code within a file can therefore shift a count by one. The fix is the same marker or a baseline bump, both visible in review.

## 2. Under-block

The rule misses some real fixed waits by design: delays given by a variable or constant, waits on a line that wraps the delay onto a later line, waits inside loops, and helpers with other names. It also cannot tell a fixed wait under fake timers from a real one. The choice is to miss cases rather than flag harmless code.

## 3. Level-of-abstraction fit

This is a test-suite hygiene rule, so it lives as a unit test reading test sources with `fs`, in the same shape as `tests/unit/test-socket-path-ratchet.test.ts`. No production code or build script is involved.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change adds no runtime decision point; it is a test that fails on a counted structural pattern.

## 4b. Judgment-point check

The counter is a structural line pattern with a numeric floor, not a judgment about whether a given wait is safe. The escape marker records the human judgment where one is needed.

## 5. Interactions

- The test reads every test file once per run; about 6,500 small files, a few hundred milliseconds of reads.
- Parallel changes that add fixed waits to a file will fail this test after they rebase onto it; they need the marker, a condition wait, or a reviewed baseline bump.
- Changes that remove fixed waits pass and print which baseline numbers can be lowered.

## 6. External surfaces

None. No network, state, or agent-facing change.

## 7. Multi-machine posture

Not applicable: the test reads files in the checkout it runs in, identically on every machine.

## 8. Rollback cost

Delete the test and its baseline file. Nothing else depends on them.

## Conclusion

The change adds one test-only guard that stops the fixed-sleep class from growing while existing fixes shrink it. It touches no product code and is ready for independent review.

## Screen

Mini, 04:09 PT 11 Dec (Turns b01c7634): tree 9be200b8 on ae441fc9, tests/unit/test-fixed-wait-ratchet.test.ts rc=0 (Tests 2 passed); tsc rc=0; lint rc=0.

## Second-pass review

**Reviewer:** echo-topic-145097 (echo-topic-145097, a peer session, not the author's subagent). CONCUR, message 8e4a2b3d-cac8-4ed1-bf39-4c014716a0d5, harm-only, one round: "CONCUR on exact tree c0afbea7. The added arrow-resolve pattern counts the specific form I flagged, applies the same threshold and loop/comment/marker exclusions, and its samples distinguish promise resolution from timeout rejection and abort callbacks. I found no remaining concrete harm in this delta. (Tree 9be200b8 is the same files on base ae441fc9; the baseline was regenerated there with identical per-file counts, only its generatedFrom line differs.)"

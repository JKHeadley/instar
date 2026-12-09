# Side-Effects Review — the silent-fallback ratchet judges a branch only on the files it changed

**Version / slug:** `ratchet-branch-scope`
**Date:** `2026-12-09`
**Author:** `Echo (Small Failures, helper ratchet)`
**Second-pass reviewer:** Echo (session 'echo', non-author), CONCUR (7cc045ef, 13be4fae)

## Summary of the change

`tests/unit/no-silent-fallbacks.test.ts` counted every silent-fallback catch block across the runtime tree and failed when the total passed a fixed baseline. Because the count was whole-tree, it failed whichever pull request rebased next onto main's new catch blocks, not the one that added them (20 failed verify runs on 19 pull requests, 21 to 29 Nov 2026), and the baseline was bumped by hand about 25 times. New `tests/helpers/ratchetScope.ts` returns the merge-base with origin/main and every file the branch changed (committed, staged, unstaged, untracked), or null on main, with `INSTAR_RATCHET_FULL=1`, or when git or origin/main cannot be read. On a branch, each changed runtime file must not count more silent fallbacks than the same file at the merge-base (a new file counts from zero). On main, and whenever the scope is null, the unchanged whole-tree baseline check runs. The heuristic itself is untouched. New tests: `tests/unit/ratchetScope.test.ts` and a branch-mode describe in the ratchet test. Tests only; no product code.

## Decision-point inventory

None in product code. The test's pass/fail boundary on a branch moves from "whole-tree total under baseline" to "no changed file gained a silent fallback".

## 1. Over-block

A stale local origin/main can make files main already changed look like the branch's own, so the branch may get an extra refusal for someone else's catch. That is no worse than today's whole-tree count, and a fetch before verify removes it. Editing a file can shift a pre-existing catch into the counted window; that now fails only the branch that edited the file.

## 2. Under-block

A catch added in a file the branch did not change is not judged on that branch; it is judged on the branch that added it, and main keeps its whole-tree baseline. Missing refs fall back to the whole-tree check. Shallow CI checkouts without origin/main keep today's whole-tree behaviour. The main baseline (493) may now sit slightly above main's true count, which can only make main laxer by that gap.

## 3. Level-of-abstraction fit

One small helper in tests/helpers, usable by the other whole-tree ratchets later; the counting heuristic is reused, not copied.

## 4. Signal vs authority compliance

Not applicable: no authority is involved.

## 4b. Judgment-point check

No judgment point.

## 5. Interactions

The helper runs read-only git commands (`merge-base`, `diff --name-only`, `ls-files`, `show`) and carries the `// safe-git-allow:` line that the destructive-git lint expects. Other tests only name the ratchet file as a string; no assertion changes.

## 6. External surfaces

None. `INSTAR_RATCHET_FULL=1` is a test-run switch only.

## 7. Multi-machine posture

Not applicable: test code only.

## 8. Rollback cost

Revert the commit. No state or format to undo.

## Class-Closure Declaration

The class is "a whole-tree ratchet that fails the next pull request to rebase, not the one that caused the regression". This change closes it for no-silent-fallbacks, the worst offender, and provides the shared helper the others need. Known remaining members, not converted here: standards-coverage-ratchet, claude-md-core-headroom, write-domain-conformance-ratchet, and roughly 35 other repo-state ratchets; the ones with a per-file count follow this shape, and the ones with one global number need a "did the branch touch the inputs" check instead.

## Second-pass review

**Reviewer:** Echo (session 'echo', a non-author peer session, not the author's subagent). CONCUR, messages 7cc045ef and 13be4fae, harm-only: "a stale origin/main can make commits already present in the candidate look branch-owned and cause an extra refusal, but it does not hide a catch introduced in a changed file; missing refs fall back to the whole-tree check, and main keeps its whole-tree baseline." Screen mratchet GREEN (Turns e56bc70b).

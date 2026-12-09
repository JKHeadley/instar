<!-- internal-only -->
# The silent-fallback count judges a pull request only on the files it changed

## What Changed

New test helper `tests/helpers/ratchetScope.ts`: `branchRatchetScope()` lists the files a branch changed since its merge-base with origin/main (committed, staged, unstaged and untracked), or returns null on main, with `INSTAR_RATCHET_FULL=1`, or when git or origin/main cannot be read. `tests/unit/no-silent-fallbacks.test.ts` uses it: on a branch, each changed runtime file must not count more silent fallbacks than the same file at the merge-base; on main, the whole-tree baseline (493) applies as before. The heuristic and the `@silent-fallback-ok` marker rule are unchanged. Test-only.

## Evidence

The whole-tree count failed 20 verify runs on 19 pull requests between 21 and 29 November 2026 (`tests/rule-tests.json`), usually on a pull request that rebased onto someone else's new catch block. Tests: `tests/unit/ratchetScope.test.ts` (branch, main, override, no-git, real throwaway repo) and the branch-mode cases in `tests/unit/no-silent-fallbacks.test.ts`.

## What to Tell Your User

None — internal change (no user-facing surface).

## Summary of New Capabilities

None — internal change (no user-facing surface).

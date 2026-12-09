<!-- internal-only -->
# Two more whole-tree checks judge a pull request only on what it changed

## What Changed

Two tests now use `tests/helpers/ratchetScope.ts` the way the silent-fallback count does; on main each runs exactly as before. `tests/unit/standards-coverage-ratchet.test.ts`: the hand-updated article count is skipped on a branch that did not change `docs/STANDARDS-REGISTRY.md`. `tests/unit/claude-md-core-headroom.test.ts`: the core headroom check is skipped on a branch that changed nothing under `src/`. Test-only.

## Evidence

Each check counted the whole tree, so a change on main held every later pull request red. New cases: "the article-count literal is skipped only on a branch that left the registry alone" (standards), "the headroom check is skipped only on a branch that changed nothing under src/" (headroom).

## What to Tell Your User

None — internal change (no user-facing surface).

## Summary of New Capabilities

None — internal change (no user-facing surface).

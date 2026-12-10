# Side-Effects Review — agent home is not dirty-worktree evidence

**Version / slug:** `agent-home-not-dirty`
**Date:** `2026-12-10`
**Author:** `Echo Bugs`
**Second-pass reviewer:** `pending`

## Summary of the change

`makeWorktreeDirtyCheck` (`src/core/worktreeDirtyCheck.ts`) takes a new optional `excludeRoots`. After the session folder is resolved with realpath, an exact match on the realpath of an excluded root returns "not dirty" before git is run. A root whose realpath fails is compared by its raw path. `src/commands/server.ts` passes `excludeRoots: [config.projectDir]` (the agent home) where the yield-safety dirty check is built.

Harm removed: the agent home permanently holds ~640 uncommitted agent-state files, so every session there was logged "mid-work" with `uncommitted-worktree-work` on reap and queued for a "commit your worktree" revival it could not act on, then reaped again (9 such closures since 9 Dec). The closing itself is unchanged (BUILD-SESSION-YIELD-SAFETY-SPEC R1: a dirty worktree is a revival signal, not a block).

## Decision-point inventory

- `dirtyCheck(worktreePath)`: one new early return for an exact excluded-root match. Feeds R1 pre-kill evidence and the R2 ResumeQueue delivery check.

## 1. Over-block

None. The change can only remove a revival signal; it never blocks or delays a kill.

## 2. Under-block

Residual: a session doing real work in the agent home itself loses this revival signal. That signal could never tell its edits from standing agent state anyway, so it was noise there. Worktrees nested under the home (`<home>/.worktrees/<x>`) are still checked.

## 3. Level of abstraction

Right layer: the shared dirty-check helper is the one place both R1 and R2 judge "is this real work", so the exclusion applies to both identically. The root list is injected by the server, keeping the helper free of agent-layout knowledge.

## 4. Signal vs authority

Signal only. The dirty check produces revival evidence; this narrows that evidence. No new authority.

## 5. Interactions

- R2 delivery check: an agent-home session already queued would now read "clean". Revival delivery also needs a real commit, so no false delivery is claimed beyond what the clean read allows; the loop stops instead of repeating.
- Per-path cache: the excluded path returns before the cache, so nothing stale is cached for it.

## 6. External surfaces

None. No routes, config keys or messages change.

## 7. Credentials

None touched.

## 8. Rollback cost

Revert the commit; no state, no migration.

## Tests

`tests/unit/worktreeDirtyCheck.test.ts`, describe `excludeRoots`: exact home match → false with zero git calls; `<home>/.worktrees/feat` → true; no `excludeRoots` → unchanged true; realpath applied to both sides; a root whose realpath throws does not break the others.

## Second-pass review

**Reviewer:** Gap Fixes (echo-gap-fixes-go-live), message f59681f8, 10 Dec 07:53 PT: CONCUR, no named harm. Checked against the base: the dirty result is used only at SessionReaper ~2018 and SessionManager ~4464, both only adding 'uncommitted-worktree-work' to workEvidence (revival eligibility); terminate runs either way and collection is fail-open, so excluding the agent home can only remove a revival, never cause or stop a kill; no file is touched; other strong evidence still makes a session revivable; exact realpath match keeps <home>/.worktrees/x checked; the feature stays dev-gated. One review round, done.

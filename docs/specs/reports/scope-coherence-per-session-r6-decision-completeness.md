# R6 — Decision-completeness review: scope-coherence-per-session

Reviewed the round-6 spec against origin/main 8a913a6197 in this worktree. Read-only; no tests run.

**Verdict: MINOR ISSUES** (one DESIGN finding, narrow; the rest are precision)

Counts: `frontloaded-decisions: 4`, `cheap-tags: 0`, `contested-then-cleared: 1` (retention and size limits), `contested-rejected: 0`, `open-user-decisions: 0`

## Round-5 findings

| R5 | Status |
|----|--------|
| 1 Codex reads of design documents never counted | **Resolved.** Codex now goes quiet (Frontloaded Decision 2, design item 4). The Codex counter moves to a follow-up with a named route, and silence is tested. A false nudge can no longer happen. |
| 2 Multi-machine mechanism | **Partly resolved.** The POST routes are classified `machine-local` and taken off the inventory. Two pieces still don't fit the registry: see finding 1. |
| 3 Hand-started Codex payload test | **Resolved, moot.** Codex is quiet whatever the id. |
| 4 Reset id from the shared resolver | **Resolved.** §8 uses item 2's order, and a test checks that the reset and the collector use the same id. |
| 5 Fixed-limit bases | **Mostly resolved.** The 1-hour tmp age, 48 hours, 200 files, 7 days, 4 KB and 512 characters each now carry a basis. Remaining gaps are in finding 3. |

## Findings

1. **DESIGN: the `machine-local` classification is not buildable exactly as written (Multi-machine posture, §7).**
   - **(a) The GET can't be classified.** `RouteEntry.method` in `src/core/WriteDomainRegistry.ts` is a `MutatingMethod` (`'POST' | 'PATCH' | 'PUT' | 'DELETE'`), so "classify the writing `GET /scope-coherence/check`" doesn't type-check. The builder would have to choose between widening the registry type (shared infrastructure), turning the GET into a POST (a published API change), or leaving it unguarded.
   - **(b) The convergence story is unstated, and the spec's basis contradicts the registry's own pattern.** A `machine-local` entry must carry a `ConvergenceStory` (`logical` plus `onSharedGitSyncedPath`, and a `fileLevel` arm when that is true), checked by I9. The spec rests on ".instar/state/ is not synced (.gitignore from init.ts)". But every existing machine-local state entry declares `onSharedGitSyncedPath: true` with a `git-sync-excluded` arm in `FileClassifier.ts`, whose comment says "Deliberately NOT the whole `.instar/state/` tree". The hooks and the sweep also write the directory directly, which is what `MACHINE_LOCAL_DIRECT_WRITE_FILES` covers. Its only justification key is `hardware-bound-resource`, and that doesn't describe per-session nudge state.
   - **Resolution: frontload all three.**
     - (a) The GET stays unclassified and unguarded, as today, with that written down.
     - (b) Story `{ logical: 'ephemeral-rebuildable', onSharedGitSyncedPath: true, fileLevel: 'git-sync-excluded' }`, plus a `FileClassifier` exclusion for `.instar/state/scope-coherence/`.
     - Either add a justification key for the direct writes (and say so), or state why no direct-write entry is needed.

2. **PRECISION: wrong method names in §6 and §10.** `SafeFsExecutor` has `safeUnlinkSync` (line 582), not `safeUnlink`, and has no async unlink. "Asynchronously in batches of 50" therefore means sync unlinks with a yield between batches. Say so. The claim that there is no file rename is correct (only `safeRenameDirSync` exists).

3. **PRECISION, fixed limits.** These still have no stated basis: the batch size of 50, the 100-character basename in the block reason, and the record route refusing a new file once 200 exist (that one is harmless, since no hook calls `record`). Also, 1,024 characters is stated as "one contract", which explains why there is one limit, not why it is 1,024. No legitimate counterexample was found for any of them (observed ids are about 36 characters). Add one-line bases. The rest are cleared: they fail toward a later nudge only and touch nothing in the non-cheap list.

4. **PRECISION: the Codex follow-up route.** The spec says it is "sent to the Chief of Staff for an owner when this spec is approved, with Project Alignment as reviewer". It names an owner and a handoff but no check that it landed (for example, a commitment id). The goal doesn't depend on it, so this doesn't block. Recording it as a tracked commitment at approval would close the loop.

# R7 — Decision-completeness review: scope-coherence-per-session

Reviewed the round-7 spec against origin/main 8a913a6197 in this worktree. Read-only; no tests run.

**Verdict: MINOR ISSUES** (no DESIGN findings; two PRECISION items left behind)

Counts: `frontloaded-decisions: 4`, `cheap-tags: 0`, `contested-then-cleared: 1` (retention and size limits), `contested-rejected: 0`, `open-user-decisions: 0`

## Round-6 findings

| R6 | Status |
|----|--------|
| 1 `machine-local` classification not buildable | **Resolved.** (a) `GET /scope-coherence/check` becomes read-only, so no GET classification is needed. A grep finds no caller of that route outside `routes.ts`, and the checkpoint hook records its own prompts. (b) The story `{ logical: 'per-machine-path', onSharedGitSyncedPath: true, fileLevel: 'git-sync-excluded' }` passes `storyValid()` (`WriteDomainRegistry.ts` around line 101). The `FileClassifier` exclusions for the directory and the legacy file are named. (c) The new `ephemeral-session-scratch` justification is defined and tested, including that every entry using it is in the sync exclusions. |
| 2 `safeUnlinkSync` naming and async batches | **Resolved.** The spec now names `safeUnlinkSync` in batches of 50 with a yield between batches. |
| 3 Missing limit bases | **Resolved.** The batch of 50 (well under 50 ms), the 100-character names (enough to recognise a file name), the 200-entry summary (readable; detail is available by id) and the 1,000-session target (measured: 836 transcripts changed in 48 hours on 29 Nov) each have a basis. The 1,000 basis is real evidence, and losing state only ever delays a nudge. Cleared. |
| 4 Codex follow-up landing check | **Resolved.** It becomes a tracked commitment at approval, with a review date of 6 Dec, and its id goes in the pull request description. |

## Findings

1. **PRECISION: a stale sentence in §6 Bounds.** "More than 200 sessions active within 48 hours on one machine would be unusual" contradicts the new 1,000-session target and its basis of 836 measured. Change it to 1,000, or delete it.

2. **PRECISION: the precedent named in the Multi-machine posture.** The spec says its story matches "the disk-steward precedent", but disk-steward declares `logical: 'pool-scope-read-merge'`, not `per-machine-path`. The chosen story is valid on its own (the `per-machine-path` route entries around line 383 use it), so only the citation is wrong.

No buried decisions, conditional branches needing a human answer, approval ceremonies or unrouted cross-boundary work remain. An agent can build this in one run.

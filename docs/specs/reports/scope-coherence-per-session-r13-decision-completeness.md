# R13 — Decision-completeness review: scope-coherence-per-session

Reviewed the round-13 spec against origin/main 8a913a6197 in this worktree. Read-only; no tests run.

**Verdict: CLEAN** (one PRECISION note, left behind)

Counts: `frontloaded-decisions: 4`, `cheap-tags: 0`, `contested-then-cleared: 1` (retention and size limits, as in R7), `contested-rejected: 0`, `open-user-decisions: 0`

## Round-12 finding

| R12 | Status |
|----|--------|
| 1 `safeRmdir` naming and the duplicated test sentence | **Resolved.** It now reads `SafeFsExecutor.safeRmdirSync`, never `recursive`, only once the directory is empty, and the duplicate sentence is gone. |

## Round-13 changes, checked

- **A reset sets `lastActivity`.** Every summary entry now has an ISO `lastActivity`, which is the shape the pool merge validates. The age sweep goes by modification time, so a reset also keeps the session young, which fits an active session. Cleared.
- **The leftover `local/` is swept by age only, never by the 1,000 cap.** That protects another unpaired writer on a synced folder. Cleared.
- **The pool merge is grouped by machine id**, with a `truncated` flag for each machine, because one key can legitimately appear on two machines. Cleared.
- **The rejoin race is accepted.** A revoked machine rejoining under the same id can lose files for one sweep. It is stated, tested, and costs nudge counts only. Cleared.
- **The defect test is a real run** of today's generated hook against an authenticated server. Cleared, with the note below.

## Findings

1. **PRECISION: an unstated outcome of the real-run defect test (ELI16, Problem statement, Tests).** The spec now says the 401 is "derived from the source … not yet from a run" and that "the build confirms this with a real run before relying on it". If that run does not reproduce the 401, the builder has no instruction. The design doesn't depend on the answer: an authenticated, per-session reset is right either way. Recommend one sentence: if the run shows today's reset succeeding, the build keeps the design unchanged, corrects the problem-statement line, and makes the test assert the observed behaviour instead.

No buried decisions, approval ceremonies or unrouted cross-boundary work remain. An agent can build this spec in one autonomous run.

# R14 — Decision-completeness review: scope-coherence-per-session (convergence check)

Reviewed the round-14 spec against origin/main 8a913a6197 in this worktree. Read-only; no tests run.

**Verdict: CLEAN** (no findings)

Counts: `frontloaded-decisions: 4`, `cheap-tags: 0`, `contested-then-cleared: 1` (retention and size limits, as in R7), `contested-rejected: 0`, `open-user-decisions: 0`

## Round-13 finding

| R13 | Status |
|----|--------|
| 1 What to do if the defect run doesn't reproduce the 401 | **Resolved.** The Problem statement now says: "If the run shows the reset succeeding, the design stands, the problem statement is corrected, and the test asserts what actually happened." Either outcome is buildable without asking. |

## Round-14 changes, checked

- **The summary shape is written once** (§7): `version`, `scope`, `resolver`, `truncated`, `counters`, `sessions[]`. This is the same shape the pool merge validates. There is no second definition to drift from. Cleared.
- **The per-session GET response is defined.** It has an `exists` flag, zero and null defaults for an unknown session, defaults for a session with only a collector file, and `exists: true` with `resetAt` after a reset. It leaves out `sessionDocsRead` and paths, consistent with the summary. Cleared.
- **Files are created only at the first depth increase.** A plan read with no file writes nothing, and `sessionStart` is the first edit. Both are tested. This is consistent with item 1's "first counted action" and with the checkpoint file needing depth ≥ 20, so it can't exist without a collector file. Cleared.
- **The pool merge groups by the authenticated peer the read contacted.** A machine id inside the peer's body is ignored, and a peer whose `resolver` isn't `ok` shows as unknown. Tested beside a healthy peer with zero sessions. Cleared.
- **rmdir runs only when the listing shows the directory empty.** Otherwise a skip reason is recorded, with no failed delete, and a test covers it. Cleared.
- **The collision wording** now gives 128 bits and calls collisions negligibly unlikely, instead of claiming they never happen. Cleared.

## Findings

None. No buried decisions, unstated defaults, conditional branches needing a human answer, approval ceremonies, rejected cheap tags, unbased fixed limits or unrouted cross-boundary work remain. `## Open questions` holds no owner decision. From the decision-completeness perspective this spec has converged. An agent can build it in one autonomous run.

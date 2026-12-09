# Session-start stall fixes, in plain words

These changes reduce pauses in Echo while it starts sessions, checks work, and shows the Needs-you list. Before, starting a session could reread thousands of old activity files several times. A missing worktree index could still trigger a slow process scan even though the safe answer was already to keep everything. Session checks also launched repeated process and terminal queries, while the Needs-you screen repeatedly resolved the same machine addresses and filled the log with duplicate warnings.

The changes reuse a small index and recent process snapshots, skip the unnecessary scan when it cannot change the answer, and resolve each audience only when a document actually needs the owner. Existing records remain on disk, the index can be rebuilt, and uncertain worktree state still errs toward keeping data.

The patch set passed the reported Mini screen: 805/805 unit, 55/57 integration with two skipped and no failures, 8/8 e2e, typecheck and lint clean. No real harm found in review; the remaining cache timing and first-rebuild limits are follow-ups.

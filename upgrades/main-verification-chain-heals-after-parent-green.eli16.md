# Main verification chain repair

The merge line can fall behind when a change lands while the full check of its parent is still running. The child is first queued for a full main check because its parent is not green yet. Once that parent finishes green, Local Verify now checks the child's existing signed proof again. If it still proves the exact landed tree and all current safeguards pass, Local Verify marks the child green and removes only its matching queued full check. Otherwise, the full check stays queued.

The normal dispatch path already refreshes a queued main check against the protected current head immediately before it starts. It keeps the pinned retry after a first main failure, so a moving branch cannot replace the run needed to confirm that failure.

This only changes when Local Verify reuses evidence it already trusts. It does not change which tests must pass, how a PR is merged, or the independent full-check schedule. If any part of the proof is missing, the full check remains queued.

If checking the proof encounters an error, Local Verify clears the temporary hold on that matching main check, resumes the full check, and records the error in its audit log.

Open PR #4379 (which replaces #3893) also touches the service and its test file. Its tests cover release-fragment admission and stale queue cleanup; this regression is in the separate equal-tree credit group. The changes share no hunks, so neither PR needs to land first.

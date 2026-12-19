# Side-Effects Review — The Reaper Generated-Files Test Names Its Checkouts Per Run and Shows Its Errors

**Version / slug:** test-reaper-generated-files-shows-errors
**Date:** 2026-12-19
**Author:** Echo, Small Failures (from the Chief of Staff's #4803 question, bab83b65, and the #4808 approval, 32a1d7a8)
**Second-pass reviewer:** to be named after the non-author review
**Change class:** capability — ladder: not applicable: no config flag, the reaper generated-files integration test names its checkouts uniquely per run and prints each unexpected reaper error

## Summary of the change

tests/integration/agent-worktree-reaper-generated-files.test.ts:

1. **Run-unique checkout names.**
   - Before: the three fixture checkouts were `.worktrees/merged`, `.worktrees/with-logs` and `.worktrees/real-nm` under the test's mkdtemp root.
   - After: each name ends with that root's own mkdtemp suffix (`merged-<suffix>` and so on), and the dry-run lookups and archive paths use the same names.
   - Why: the reaper's process check (`commandsName` in src/monitoring/agentWorktreeGit.ts, used by the final re-check and by `isInUse`) also matches any command line naming `.worktrees/<folder name>`, whatever root comes before it. On #4808 (M5, 19 Dec, attempt 53437d7b), the 'INSTAR_AUDIT_LOG_DIR pointing inside the checkout keeps it' case got "final re-check: a running proc…" instead of the INSTAR_AUDIT_LOG_DIR reason.
     - Machine Stewardship read that from the M5 report (7c7d84f7) and matched it to the command-line branch only, at agentWorktreeGit.ts:1420 (de33aaee).
     - Scaling ran the real `commandsName` and showed that a command naming `/tmp/other/.worktrees/merged` matches `/tmp/own/.worktrees/merged`, and that a unique folder name removes the foreign match while keeping the checkout's own absolute and relative matches (f3d44a54).
   - No captured command line identifies the process, so this removes the collision without naming its owner.
   - The real process check stays on, and every assertion is unchanged.
2. **Error text in the full-remove check.**
   - Before: `expect(errors).toEqual([])` compared the reaper's error events as objects. On failure vitest printed only `expected [ …(1) ] to deeply equal []`, so the error could not be read (#4803, M5, attempt b19d8dde; Machine Stewardship 334dac2f, Scaling 11f2cb60).
   - After: `expect(errors, message).toEqual([])` carries each error's stack (or message, or String() for a non-Error), joined and cut at 4,000 characters. It passes and fails exactly as before.

No assertion is relaxed. No retry or timeout is added, and no src file changes.

## Decision-point inventory

None.

## 1. Over-block

None. The process check runs against the same checkouts under different folder names.

## 2. Under-block

None. A process that names the test's own checkout still matches it: Scaling's run showed both the absolute and the relative matches remain. An empty error list is still required.

## 3. Level-of-abstraction fit

Fixture naming and one assertion message in one test file. Production matching is not changed here. The production follow-up is on the Monday list: a process naming an unrelated same-name folder can keep a worktree, the safe direction (Chief 32a1d7a8).

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

- The case 'INSTAR_AUDIT_LOG_DIR pointing inside the checkout keeps it' keeps its assertions and now runs on the run-unique name.
- Open PR #3493 (last updated 19 Nov, held) also edits this file. A rebase would meet small overlaps in the fixture.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** this file's failures in the Local Verify journal and flaky history, and open PRs touching it.
- **Found:** 5 failures since 23 Nov, including #4803 and #4808 on the M5 today. #3493 edits the same file.
- **Differs:** the fixture no longer collides with another process's same-name folder, and the next failure is readable.

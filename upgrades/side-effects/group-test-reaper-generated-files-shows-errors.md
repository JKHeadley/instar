# Side-Effects Review — Group: the reaper generated-files test names its checkouts per run and shows its errors

**Version / slug:** `group-test-reaper-generated-files-shows-errors`

**Change class:** capability — ladder: not applicable: no config flag, the reaper generated-files integration test names its checkouts uniquely per run and prints each unexpected reaper error

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/integration/agent-worktree-reaper-generated-files.test.ts: the three checkout folders take a name unique to the run, and the full-remove case's empty-errors check carries each error's text in its message; no src change | test-reaper-generated-files-shows-errors.md | the touched test file through Turns; receipts named in the description |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; none added: test only.

## Signal vs authority
No authority added.

## Multi-machine posture
Not a verifier change.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** this file's failures and open PRs touching it
- **Found:** 5 failures since 23 Nov, 2 on the M5 today (#4803, #4808); #3493 also edits the file
- **Differs:** the fixed folder names no longer collide with another process, and the next failure names its error

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. On 1e12b93c they verified the bundle, manifest, parent 66ef70d6, tree dcf438b3 and the exact diff, and found that undoing the three name substitutions gives back the old test apart from the new declarations, set-up and comments: all 31 assertions, the real process check, the error message and the archive checks remain (35f869d2). The error-text form passed their Vitest 2.1.9 probe on 08308dc2 (6ed1821c). Limit: the M5 result proves a refusal on a process naming the checkout, and the match across roots was reproduced separately (Scaling f3d44a54). No captured command line identifies the process that matched.

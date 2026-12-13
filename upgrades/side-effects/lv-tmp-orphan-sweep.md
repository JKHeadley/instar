# Side-Effects Review — Local Verify sweeps work again and cover lane temp folders

**Version / slug:** `lv-tmp-orphan-sweep`
**Date:** `2026-12-10`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: the Local Verify orphan sweep was refused on agent homes that are git checkouts, and lane temp folders of runs cut by a restart were never removed — surface: the start-of-run sweep lists its own clone and removes old unused lv-tmp folders`

Tier 1, reversible code change. Tests are authored but not run because the coordinator owns the test slots.

## Summary of the change

`sweepOrphanVerifyRuns` calls `git worktree list --porcelain` in the verifier's bare clone. The `localVerifyCloneOk` carve-out in `SafeGitExecutor` admitted the `worktree` subcommands `add`, `remove` and `prune` but not `list`, so the read fell to the normal source-tree guard, which walks up from the bare clone to the agent home's `.git` and refuses. The other verifier calls work because they are inside the carve-out; changing their cwd would not help, since the guard also checks the pinned git dir. The fix adds `list` (a pure read) to the same carve-out, under all its existing conditions. The sweep also calls a new `sweepOrphanTempDirs`, which removes `lv-tmp-*` folders directly in the run temp root that are older than `2 × totalActiveMs` (4 h) by mtime, used by no running process, and marked as this agent's: the real `mkdtemp` seam writes `.lv-owner` (this agent's verifyRoot) into every `lv-tmp-` folder it makes, and the sweep's `ownsTemp` seam reads it with `O_NOFOLLOW` through the existing `readRegularBounded`.

## Decision-point inventory

- `isLocalVerifyCloneInvocation` worktree subcommands — modify — admit `list`, a read, for the verifier's own clone only.
- `sweepOrphanTempDirs` age rule — add — 4 h by mtime plus the existing in-use check decide that a lane temp folder is abandoned.

## 1. Over-block

None added. A temp folder younger than 4 h, unreadable, a symlink, or in use is kept and counted, so a cut run's temp may stay up to 4 h before the next run start removes it.

## 2. Under-block

The carve-out still requires every target and the pinned git dir to be inside this agent's verify root and git's own probe to resolve the repository there; `list` writes nothing. For temp, only names starting `lv-tmp-` directly in the temp root, real directories by `lstat`, and the delete itself goes through `removeScopedTree`, which refuses anything whose realpath is outside an `lv-` temp folder. The temp root is shared by every agent on the machine, so a folder is removed only when its owner marker names this agent's verify root; another agent's folder, an unmarked one (made before this change, or where the marker write failed) and an unreadable or symlinked marker are left alone, and Disk Steward's daily sweep handles old unmarked ones by name.

## 3. Level-of-abstraction fit

The fix is at the carve-out that already owns the verifier's git calls, not a cwd workaround or a global guard change. Temp cleanup sits in the existing sweep that runs at each run start, next to the checkout cleanup, and uses the existing fs seam.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change adds no new authority over judgment; it is a narrow structural cleanup rule on the verifier's own scratch folders.

## 4b. Judgment-point check

The age rule is a structural invariant: a run cannot be active past its total deadline plus waits, so a folder untouched for twice that deadline and used by no process is abandoned.

## 5. Interactions

- The run's own lane temp folders are created just before the sweep, so they are young and in use and are kept.
- A sweep failure is logged (`orphan-tmp-sweep-failed`) and never fails the verify; the temp part runs even when `kept-failed.json` is unreadable, since it does not depend on that list.
- The marker is a hidden `.lv-owner` file inside the lane's TMPDIR; a test that counts every entry of TMPDIR itself would see it. Tests make their own folders under TMPDIR, so none is expected to.
- The process reaper and the disk steward are unchanged.

## 6. External surfaces

Run logs gain one `orphan-tmp-sweep { removed, kept }` line per run. No routes, config or user messages change.

## 7. Multi-machine posture

Machine-local: each machine sweeps its own temp root at its own run starts. Nothing is replicated.

## 8. Rollback cost

Revert the code and ship the normal patch update. No state or migration; removed folders were abandoned scratch.

## Conclusion

The sweep stops being refused on agent homes that are checkouts and now also removes abandoned lane temp folders, without widening the guard beyond one read for the verifier's own clone.

## Screen

Screen by Turns on this exact code tree: whole tests/unit/localVerify folder plus the SafeGitExecutor tests, lint and tsc.

## Second-pass review

**Reviewer:** echo-disk-steward (echo-disk-steward, a peer session, not the author's subagent). CONCUR, message ef0c3016-1be3-45b3-a1ec-44fd0c817e2e, harm-only, one round: "CONCUR, no real harm. The marker uses an exclusive create, mode 600, and only on lv-tmp-. A missing, foreign, unreadable or symlinked marker means keep. lv-tmp folders are the lanes' TMPDIR, so every test now sees a .lv-owner dotfile in os.tmpdir(); the seven tests on ae87f8a2 that list os.tmpdir() all filter by their own name prefix, so none is affected. (Earlier full-car CONCUR 13c196b6 on cbf6734e.)"

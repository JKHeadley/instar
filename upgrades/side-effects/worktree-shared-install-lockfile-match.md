# Side-Effects Review — a new worktree reuses the shared install only for the same lockfile

## Summary of the change

Tier 1 (a revert fully undoes it). One source function and a new exported helper (`sameLockfile`), one new unit test file and one integration case; about 70 lines. One review round.

`maybeShareNodeModules` (used only when the verified dependency store is off, as on the M5, Laptop and Mini) now returns null unless the source checkout's `package-lock.json` and the new worktree's are byte-identical, or both are missing. On null, `createWorktree` already runs `npm ci` under `process.execPath` when the repo needs `better-sqlite3`, so the branch gets its own install under the pinned Node.

## Decision-point inventory

- Lockfiles differ, or only one exists: before, the install was shared; now nothing is shared.

## 1. Over-block

A worktree whose lockfile differs now takes a full `npm ci` (about a minute and 0.6 GB) instead of a near-free clone. That is the correct cost: the clone held the wrong packages. The source checkout (often the agent home) is frequently behind main, so expect most new worktrees on stores-off machines to install rather than clone until that checkout is updated. `npm ci` needs the network and has a five-minute limit, so an offline create now fails loudly where it used to succeed with the wrong packages.

## 2. Under-block

Both lockfiles missing is treated as a match, as before: there is no evidence of a difference, and the instar repo always has one.

## 3. Level-of-abstraction fit

The check sits in the one function that decides to share.

## 4. Signal vs authority compliance

No signal or authority added.

## 4b. Judgment-point check

No LLM judgment is added or changed.

## 5. Interactions

- Verified dependency store (Studio): untouched; it already installs per lockfile.
- A repo without `better-sqlite3` gets no `node_modules` on a mismatch (no install runs), the same as `--no-share-node-modules`.
- Disk: a mismatching worktree holds its own install instead of a clone.

## 6. External surfaces

None.

## 7. Multi-machine posture

Per machine.

## 8. Rollback cost

Revert the commit.

## Class-Closure Declaration (display-only mirror)

Closes the borrowed-wrong-lockfile class for every worktree made by `instar worktree create`. Hand-made folders are covered by `instar worktree provision` (fix 1, which refuses a linked `node_modules` and probes a copied one) and by the lane-owner handoffs (fix 3).

## Conclusion

A new worktree never runs packages installed from a different lockfile.

## Second-pass review

**Reviewer:** a fresh non-author subagent, read-only, harm-only, one round. CONCUR, no real-harm findings. It checked that `npm ci` fires after a null share for the instar repo (better-sqlite3 is a dependency), that the probe and husky activation work on the fresh install, that comparing the working-tree lockfile is adequate (a pulled-but-not-reinstalled checkout is the old behaviour, not a new break), the offline and missing-lockfile cases, and types by reading. Its cost note (most creates will now install) is recorded under Over-block.

## Evidence pointers

- Code: src/core/InstarWorktreeManager.ts (`sameLockfile`, `maybeShareNodeModules`).
- Tests: tests/unit/sameLockfile.test.ts (four cases); tests/integration/instar-worktree-create.test.ts ("shares no node_modules when the source install was built from a different lockfile").
- Incident rows: Version Compatibility (topic 155011) work-folder list, 30 Nov, 1 Dec 08:04, 6 Dec 02:48.

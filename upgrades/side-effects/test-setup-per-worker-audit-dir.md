# Side-Effects Review — Tests Write the Audit Log to a Per-Worker Folder

**Version / slug:** test-setup-per-worker-audit-dir
**Date:** 2026-12-19
**Author:** Echo, Small Failures
**Second-pass reviewer:** Ladder Operations (non-author)
**Change class:** capability — ladder: not applicable: no config flag, the change only points the test suite audit log at a per-worker temp folder

## Summary of the change

Tier 1, test setup only, for speed (Chief 926daaf1). The destructive-ops audit log defaults to <cwd>/.instar/audit/destructive-ops.jsonl (SafeGitExecutor.ts:1016-1024). Every test worker runs from the repo root, and tests/vitest-setup.ts strips INSTAR_AUDIT_LOG_DIR with the other INSTAR_* variables, so every SafeFs and SafeGit call in every worker appends to that one file. The semaphore burst study (19 Dec) found about 30,000 appends from one file alone.

tests/vitest-setup.ts now sets INSTAR_AUDIT_LOG_DIR to a mkdtemp folder of its own, after the strip, in the same form as the spawn-holders block above it, and removes the folder on process exit with plain fs.rmSync. The log stays on: INSTAR_AUDIT_LOG_DISABLED is not set. A test that sets or clears the variable itself still wins, because it runs after the setup file.

A guard test, tests/unit/test-setup-per-worker-audit-dir.test.ts, checks that the folder is set, absolute, in the temp dir and outside the repo, and that an audit entry lands in it.

## Decision-point inventory

None: test setup only.

## 1. Over-block

None.

## 2. Under-block

None. Every test keeps the audit log on.

## 3. Level-of-abstraction fit

The setup file already gives each worker its own spawn-holders file the same way (test-worker-spawn-holders).

## 4. Signal vs authority compliance

No authority change.

## 4b. Judgment-point check (Judgment Within Floors standard)

None.

## 5. Interactions

Inventory of the 25 test files that name the audit file or its variables (slowtests/audit-dir-inventory-20261219.md):
- 22 set the variable themselves, so they are unaffected. The closest, agent-worktree-reclaim-live.test.ts:169, asserts the default path but deletes the variable first (:73) and restores the saved value (:98).
- 0 read or assert the default <cwd> path without setting the variable.
- 1 names it only in a fixture string.
- 2 spawn children. nuke-c-min builds its child environment from a whitelist with its own folder. backup-snapshot-worker passes the variable to a worker thread and asserts nothing about the audit log.
- 12 restore by deleting the variable, so later tests in that file go back to the shared file. No assertion changes. Not changed here, so this change reduces the shared-file contention but does not remove all of it.
The credential-resolution audit (SafeGitExecutor.ts:1157) reads the same variable; the three tests that read that file set their own folder.

## 6. External surfaces

None.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change. No paired install.

## 8. Rollback cost

Revert the commit.

## Migration parity

No agent-installed file changes.

## Unverified, stated plainly

The gain is not yet measured: one unit lane run before and one after, on the same machine, comes before any claim. The change is kept only if it is faster and nothing new fails.

## Seen before

- **Searched:** upgrades/side-effects for INSTAR_AUDIT_LOG_DIR and INSTAR_HOST_SPAWN_HOLDERS_PATH.
- **Found:** test-worker-spawn-holders and group-36-test-setup (9 Dec, #4456: the per-worker spawn-holders file); cred-isolation-p3d (the credential audit reading the same variable).
- **Differs:** the same per-worker pattern, applied to the audit log for speed rather than isolation from the live agent.

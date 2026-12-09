# Side-Effects Review — hand-made work folders get the same setup as created ones

## Summary of the change

Tier 1 (a revert fully undoes it). Five source files, one new test file, an awareness entry and a release note; about 330 lines added and 80 removed, most of them the move of existing create-time steps into `provisionWorktreeFolder`. One review round; no commit attempts yet.

- `InstarWorktreeManager.createWorktree`: its post-`git worktree add` steps (identity, dependencies, SQLite probe, husky hooks, hook Node pin) move unchanged into `provisionWorktreeFolder`. On the create path `node_modules` never exists, so behaviour is the same.
- New `provisionExistingWorktree` and `instar worktree provision <path>`: run those same steps on a checkout made another way. A real `node_modules` is kept and must load `better-sqlite3` under the pinned Node. A `node_modules` symlink is refused. A folder whose git common dir is not the resolved instar repo's is refused.
- `ensureHuskyHooksActive`: after the shim check it also makes `core.hooksPath` resolve to `.husky/_`. It clears a per-worktree override when `extensions.worktreeConfig` is on, writes the shared value only if still needed, re-reads, and throws if it still does not resolve.
- `SafeGitExecutor`: the worktree-manager source-tree carve-out (`sourceTreeWorktreeManagerOk`) admits exactly two more `git config` shapes: `core.hooksPath .husky/_` and `--worktree --unset core.hooksPath`. The Mini screen (mvc1) showed SourceTreeGuard refusing the repair in every instar checkout, so without this the repair could never run.
- `src/templates/scripts/instar-worktree-create.sh`: the no-CLI fallback (raw add + `node_modules` symlink) is replaced by an error exit.

## Decision-point inventory

- `core.hooksPath` not resolving to `.husky/_`: before, accepted silently when the shim file existed; now repaired, or refused if repair does not take.
- Existing `node_modules` symlink in `provision`: refused.
- Folder not a checkout of the instar repo: refused.
- Helper with no `instar` and no `npx`: before, made a hookless folder; now exits 1.
- SourceTreeGuard, with the manager flag only: `git config core.hooksPath .husky/_` and `git config --worktree --unset core.hooksPath` now pass; every other value, key, scope and flag still trips the guard (unit-tested), and without the flag both still trip it.

## 1. Over-block

The helper's no-CLI fallback no longer makes a folder at all. A host with neither `instar` nor `npx` gets an error naming the remedy (put instar on PATH or set `INSTAR_BIN`). A folder made that way was the harm, so nothing worth keeping is blocked.

## 2. Under-block

One guard is widened by two exact shapes, both of which can only make hooks run (the value is husky's own, and the unset removes a per-folder override of it). Setting any other hooks path, or unsetting the shared one, is still refused. No other check is loosened.

Blocking-decision manifest: `instar-worktree-create.sh` stays declared non-blocking (fingerprint and reason updated in `scripts/blocking-decision-surfaces-baseline.json`). Its new stop when the CLI is unreachable is a precondition exit, the same kind the F10 census (docs/audits/phase-b/f10-triage.md, boundary cases) already counted as non-blocking; it refuses no actor's attempted action. The blocking ceiling is unchanged.

## 3. Level-of-abstraction fit

The setup lives in one function used by both commands, so lane scripts can stop hand-copying `.husky/_` and `node_modules` and call one command instead.

## 4. Signal vs authority compliance

No signal or authority added.

## 4b. Judgment-point check

No LLM judgment is added or changed.

## 5. Interactions

- Shared repo config: `core.hooksPath=.husky/_` is written to the shared config only when a folder's effective value is wrong. It is relative, so it resolves per checkout, the same value husky's own `prepare` writes, and it passes `resolveInstarRepo`'s inside-the-repo check.
- Verified dependency store (Studio): `provision` skips it when `node_modules` exists (that store refuses a present folder); `create` is unchanged.
- Existing hand-made folders are not touched until someone runs `provision` on them.

## 6. External surfaces

A new CLI subcommand and its awareness entry. One helper error message.

## 7. Multi-machine posture

Per machine; the helper template reaches existing agents through the existing `migrateWorktreeConvention` refresh.

## 8. Rollback cost

Revert the commit. A `core.hooksPath` value written by the repair equals husky's own value, so nothing needs undoing.

## Class-Closure Declaration (display-only mirror)

Closes the class at its root for every folder that is set up through `instar worktree create` or `instar worktree provision`: a folder with shims but no working `core.hooksPath` is now repaired or refused, and the helper can no longer produce a hookless folder. Lane scripts that still hand-copy are handed to their owners to call `provision` (Version Compatibility fix 3, owner handoffs).

## Conclusion

A work folder made by hand can be given the same hooks, Node pin and dependency check as a created one with one command, and the two silent hookless paths are closed.

## Second-pass review

**Reviewer:** a fresh non-author subagent, read-only, harm-only, one round. One real-harm finding: with `extensions.worktreeConfig` on, a per-worktree `core.hooksPath` override beats the shared write, so `provision` would report success on a still-hookless folder. Fixed in this tree (clear the override, re-read, throw if still wrong) with a test; the same reviewer then re-read the fix and returned CONCUR. The first Mini screen (mvc1) was red: SourceTreeGuard refused the hooksPath write, and the test repo lacked its own `.husky/_`. The guard carve-out and the fixture fix were added; a second fresh non-author subagent reviewed the carve-out (read-only, harm-only, one round) and returned CONCUR, no real-harm findings: exact length and position matching refuses any added flag or reordering; pre-verb -C/-c are parsed off before verbArgs and still count as targets; the shared write restores the agent home's existing value; the per-worktree unset only replaces an override that did not point at the folder's own checks; the Local Verify carve-out is not widened. Everything else checked clean: create-path behaviour, shared-config interaction, existing `node_modules` safety, the repo-membership check, the helper exit, types by reading.

## Evidence pointers

- Code: src/core/InstarWorktreeManager.ts (provisionWorktreeFolder, provisionExistingWorktree, ensureHuskyHooksActive), src/cli.ts (`worktree provision`), src/commands/worktree.ts, src/templates/scripts/instar-worktree-create.sh.
- Tests: tests/unit/provisionExistingWorktree.test.ts (six cases).
- Incident rows: Version Compatibility (topic 155011) work-folder list, 13 Jun to 7 Dec, plus 8 Dec 00:52 and 9 Dec 08:56 UTC.

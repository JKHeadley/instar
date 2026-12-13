# Side-Effects Review — worktree provision works from a fresh folder, with the right Node, outside the agent home

## Summary of the change

Tier 1 (a revert fully undoes it). Three source files plus tests and notes; about 150 lines added and 16 removed. One review round; second commit attempt (first Mini screen red on a test fixture, not the code).

**Change class:** correction — corrects: CMT-3530 — surface: `instar worktree provision` refused a brand-new folder, checked packages with the wrong Node, and needed INSTAR_AGENT_HOME for folders outside the agent home

- `validateInstarRepoCandidate`: the `core.hooksPath` containment check uses the new `realpathOfNearestExisting`. A hooks path that exists resolves exactly as before. A missing one resolves through its nearest existing ancestor's real path, so a fresh linked worktree whose `.husky/_` is not generated yet is no longer called "outside the repo", while a missing path under a link that leaves the repo still resolves outside.
- `provisionWorktreeFolder`: optional `nodePath` (default `process.execPath`, so `createWorktree` is unchanged) drives the `npm ci` PATH, the `better-sqlite3` probe and the hook Node pin. The failure message now names `--node` and says hooks were not switched on.
- `provisionExistingWorktree`: Node is `--node`, else the instar repo's own pin (`.husky/_/instar-node`, used only if absolute and executable), else the running Node. Agent home: when `INSTAR_AGENT_HOME` is unset and the walk from cwd finds nothing, it also walks up from the folder being provisioned and from the running CLI's location. The folder check now runs before home resolution.
- `resolveAgentHome`: new optional `extraStarts`; default empty, so every other caller is unchanged.
- `src/cli.ts`: `worktree provision --node <path>`.

## Decision-point inventory

- Repo candidate with a configured but missing hooks directory: before, refused; now accepted when the nearest existing ancestor is really inside the repo.
- Agent-home discovery with no env and no home above cwd: before, refused; now tries two more start points. Whatever is found still passes the agents-root or registered-legacy-path check and registry membership.
- Which Node runs the dependency probe and is pinned: before, always the running Node; now `--node`, then the repo pin, then the running Node.

## 1. Over-block

None added. Each change turns a refusal into an acceptance only where the refusal was wrong.

## 2. Under-block

The containment check still refuses an existing or missing hooks path that really resolves outside the repo (tested with a link). The agent-home checks are untouched. The repo pin chooses an executable, but that file is the same pin this tool writes into checkouts and the hooks already execute it on every commit, so reading it grants nothing new.

## 3. Level-of-abstraction fit

All three fixes sit in the provision path that owns them; the shared helpers gain optional inputs only.

## 4. Signal vs authority compliance

No signal or authority added. The repo-integrity check keeps its authority; it now measures a missing path correctly.

## 4b. Judgment-point check

No LLM judgment is added or changed.

## 5. Interactions

- `createWorktree` passes no `nodePath` and no `extraStarts`: byte-for-byte the same behaviour.
- `resolveInstarRepo` callers (create, provision) get the same verdicts for every existing hooks directory.

## 6. External surfaces

One new CLI option and an updated awareness entry. Error text for the SQLite probe and the agent-home refusal.

## 7. Multi-machine posture

Machine-local by design: provisioning acts on a folder on this machine. The fix reaches each machine with the build.

## 8. Rollback cost

Revert the commit. Nothing is written that the previous version did not write.

## Conclusion

The two teams that adopted `worktree provision` on 9 Dec can drop INSTAR_REPO, INSTAR_AGENT_HOME and the explicit Node from their setup lines once this build is installed.

## Second-pass review

**Reviewer:** a fresh non-author subagent, read-only, harm-only, one round (9 Dec 16:52 PST). CONCUR, no real-harm findings. It checked: `..` and symlinked ancestors still resolve outside through `realpathOfNearestExisting`, and hooks still fail loud through `ensureHuskyHooksActive`; the repo pin is read only after the repo passes validation, and anyone who can write it can already write the hook scripts git runs; `extraStarts` is used only when the env var is unset and cwd finds nothing, and every candidate still passes the agents-root, name, registry and legacy checks; `createWorktree` and the default Node are unchanged.

## Evidence pointers

- Code: src/core/InstarWorktreeManager.ts (realpathOfNearestExisting, validateInstarRepoCandidate, resolveAgentHome, provisionWorktreeFolder, provisionExistingWorktree, repoPinnedNode), src/cli.ts.
- Tests: tests/unit/provisionExistingWorktree.test.ts (five new cases; each fails with its fix removed, run on the Laptop 9 Dec 16:49 PST). Mini screen run-418 was red on the two fresh-folder cases: they relied on a husky binary on PATH. They now use a fixture prepare script that writes the shim itself; re-run on the Laptop with PATH limited to node, /usr/bin and /bin, the old cases fail the same way and the new ones pass (3 screen files, 81 tests). Related suites: 6 files, 117 tests pass. Lint: every step passes except the date-based model-registry staleness finding, which fails on main too.
- Reports: Orders Come Back (M5) and One Decision Card (Laptop), 9 Dec 2026, topic 155011, CMT-3530.

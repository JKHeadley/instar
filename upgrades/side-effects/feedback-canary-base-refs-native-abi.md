# Side-effects review: attempt clones pin main at the base; native binaries must load before use

## Summary
Tier 1 (a revert fully undoes it). 3 source files, 2 test files, about 205 added lines. Second pass required, because SafeGitExecutor is a gate.

## What changes
- `src/core/SafeGitExecutor.ts`: the attempt-clone carve-out admits `update-ref`, but only as `isAttemptBaseRefPin`: exactly two arguments, the ref `refs/remotes/origin/main` or `refs/heads/main`, and a 40-hex SHA. There are no flags, no old-value, no delete, no `--stdin` and no symbolic refs. The carve-out's other conditions stay as they were: every target inside `.worktrees/feedback-*-a<n>[-publish|-base]`, and `feedbackAttemptCloneOk` opted in.
- `src/feedback-factory/execute/executorPorts.ts`: after the detached checkout, `createClone` pins both refs at the base SHA, through the hardened git config.
- `src/feedback-factory/execute/depsCache.ts`:
  - `loadsNative` (default: `process.dlopen` in a child of `process.execPath`) gates every copied `better-sqlite3` binary, and every rebuilt one before `.ready` is written;
  - `DEPS_CACHE_LAYOUT = '2'` is part of the cache hash.

## Questions
1. **Over-block:** a binary that loads only under some other node is no longer reused. That is the intent. Cost: one extra confined rebuild when the home binary does not match.
2. **Under-block:** the load check covers `better-sqlite3`, the only allowlisted native module with a binary we place. `sqlite-vec` ships prebuilt per platform through the lockfile. The lint fix assumes lints compare against `main` or `origin/main`. `lint-expected-capacity-degradations` also tries `upstream/main`, which an attempt clone has no remote for, and falls back cleanly.
3. **Level of abstraction:** the ref pin sits where the clone is made (the executor), not in each lint. The load check sits in the cache, the one place a binary enters it.
4. **Signal vs authority:** the SafeGitExecutor change widens what an existing authority admits, by one exact argv shape. No brittle check gains blocking power, and the canary still judges confinement by effect.
5. **Interactions:**
   - the base gate clone (`-base`) and publish clone (`-publish`) are made by the same `createClone`, so they get the same pin, which is correct for both;
   - the source repo's own refs are never written (a test pins this);
   - the old cache directory is not deleted by this change; ordinary eviction removes it.
6. **External surfaces:**
   - after the next install, one confined native rebuild (network allowlist unchanged) when a new-layout cache is first built;
   - the canary's verdicts change from failing to passing on a sound sandbox, so the executor can start real attempts again, within its unchanged limits (2 concurrent, 6 starts a day, 4 open PRs).
7. **Multi-machine posture:** machine-local by design. Each machine's executor makes its own attempt clones and its own dependency cache from its own node.
7b. **Unconfined load check:** `loadsNative` runs `process.dlopen` on the candidate binary in an unconfined child, which executes that binary's static initialisers. The candidates are the base-SHA trusted install's own binaries (the agent home and earlier caches), not attempt output, so the trust boundary is the one the copy step already relied on.
8. **Rollback cost:** revert the commit. A layout-2 cache stays valid until eviction. The ref pin has no state.

## Second-pass review
**Reviewer:** independent fresh subagent (no author context, read-only), CONCUR on staged tree `914bbe1fc87bac158cb4bc143a714507375745b6`.
- It checked: argv parsing cannot smuggle `update-ref` past the exact two-argument shape; targets must still be attempt clones; the pin makes `merge-base HEAD origin/main` the base, so the base gate's diff is empty; `process.dlopen` in a child is a sound load check; the poisoned old cache is listed as a copy source but rejected by the load check.
- It asked for three edits, applied after its read: this reviewer line, the true line count, and the unconfined-load note (7b).
- It also flagged one open item: confirm the canary base gate passes on an empty diff. That is covered by the focused run in the Studio turn, and by the canary on the next install.

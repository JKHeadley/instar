# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The feedback executor's confinement canary passes its base lint gate and sqlite probe again.
- **Lint gate:** attempt clones pin `main` and `origin/main` at the attempt's base SHA. They were the agent home's local `main`, which can be months behind, so every lint that diffs against `origin/main` judged that whole gap as the change and failed the canary ("fatal: Not a valid object name main"). SafeGitExecutor admits exactly `update-ref refs/remotes/origin/main|refs/heads/main <40-hex>` inside attempt clones for this, and nothing else.
- **sqlite probe:** the dependency cache copied a `better-sqlite3` binary by package version alone. The agent home's binary was built by a different Node than the server's, so the probe failed with ERR_DLOPEN_FAILED. A candidate binary is now used only if it loads under the server's node, a rebuilt binary must load before the cache is marked ready, and the cache key carries a layout version, so a cache from the old layout is rebuilt once.

## What to Tell Your User

The automatic fixer's safety check was failing for two technical reasons unrelated to any fix: its copy of the code compared itself against a months-old starting point, and one ready-built library was made for an older program. Both are fixed, so the fixer can get past its safety check and start making real fixes.

## Summary of New Capabilities

None. This makes the existing fixer's safety check pass when the sandbox is actually sound.

## Evidence

- `tests/unit/feedback-factory/execute-attempt-git.test.ts`: `createClone` pins `main` and `origin/main` at a base newer than the source's `main`, and leaves the source's `main` untouched; `isAttemptBaseRefPin` admits only the two refs at a full SHA (no `-d`, no `--stdin`, no symbolic value, no extra argument).
- `tests/unit/feedback-factory/execute-units.test.ts`: a same-version home binary that does not load is never copied, but rebuilt and checked; a rebuild leaving an unloadable binary fails the cache, leaving no ready directory; the layout version is part of the key.
- The live failure: canary probes `sqlite-open` (ERR_DLOPEN_FAILED under node v24.14.1) and `base-lint-gate` (`fatal: Not a valid object name main`) on the Studio, 2026-11-28 22:19 PT, attempt 4.

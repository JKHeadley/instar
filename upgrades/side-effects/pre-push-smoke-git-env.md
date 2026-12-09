# Side-Effects Review — the pre-push smoke runner drops GIT_* variables before starting vitest

**Version / slug:** `pre-push-smoke-git-env`
**Date:** `2026-12-09`
**Author:** `Echo (Small Failures, helper gitenv)`
**Second-pass reviewer:** Echo (session 'echo', non-author), CONCUR (1e16d0f9)

## Summary of the change

Git runs the pre-push hook with `GIT_DIR`, `GIT_INDEX_FILE`, `GIT_WORK_TREE` and similar variables exported. `.husky/pre-push` runs `scripts/pre-push-smoke.mjs`, whose `run()` helper started every vitest process (`vitest list`, `vitest run`, the focused retry) with the hook's environment, so vitest and every test it started inherited those variables. `tests/vitest-setup.ts` deletes five of those names inside each worker, but not other `GIT_*` names, and not before or outside the worker setup file (the vitest main process, globalSetup, `vitest list --changed`). A test that runs git in a temp folder could therefore act on the real repository being pushed. New `withoutGitEnv(env)` in `scripts/lib/pre-push-scope.mjs` returns a copy of the environment without any name starting `GIT_`; `run()` passes it to every vitest child. The runner's own git reads stay in-process and still see the hook environment. Three new unit tests in `tests/unit/scripts/pre-push-scope.test.ts`.

## Decision-point inventory

None in product code. The environment handed to vitest children loses every `GIT_*` name.

## 1. Over-block

None: the push and its gates are unchanged. No test path needs `GIT_SSH`, `GIT_ASKPASS` or `GIT_TERMINAL_PROMPT` (vitest does no fetch or push).

## 2. Under-block

The full-suite path (`INSTAR_PRE_PUSH_FULL=1`, `npm run test:push`) and `pre-push-e2e-scope.mjs` do not go through this runner and still rely on the five-name list in `tests/vitest-setup.ts`. Follow-up, Fri 11 Dec. The after-the-fact fixture-pollution guard is untouched.

## 3. Level-of-abstraction fit

One function at the one place the smoke runner starts vitest, exactly where git exports the variables, rather than widening every test run's setup.

## 4. Signal vs authority compliance

Not applicable: no authority is involved.

## 4b. Judgment-point check

No judgment point.

## 5. Interactions

`vitest list --changed <base>` runs git itself; without `GIT_DIR` it finds the repository from cwd, which git sets to the worktree root for hooks, and a linked worktree's `.git` file resolves the same checkout. `tests/unit/scripts/worktree-runtime-readiness.test.ts` runs the runner with fake git and npx on `PATH`; `PATH` is kept, so its assertions are unchanged.

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable: developer tooling, host-local.

## 8. Rollback cost

Revert the commit. No state.

## Screen

mgitenv GREEN, 689/689 (Turns fb3815f2). The real-hook proof is the Laptop pre-push smoke run at publish.

## Class-Closure Declaration

The class is "a git hook's exported GIT_* variables reach tests that run git, so a test can act on the real repository being pushed". It was named before in `.husky/pre-push` (PRs #130 and #277), answered then only by the after-the-fact fixture-pollution guard, and covered partly by the five-name strip in `tests/vitest-setup.ts`. This change closes it for the smoke runner, the path the pre-push hook takes by default, for every `GIT_*` name and every vitest process. Remaining members: the full-suite and pre-push-e2e paths (follow-up, Fri 11 Dec).

## Second-pass review

**Reviewer:** Echo (session 'echo', a non-author peer session, not the author's subagent). CONCUR, message 1e16d0f9, harm-only, one round: "The runner still resolves changed files and the base in its own hook environment; only Vitest child processes lose GIT_* variables. They retain cwd, PATH, HOME, INSTAR settings, and the linked worktree .git file lets Git resolve the same checkout. The push and its gates are unchanged."

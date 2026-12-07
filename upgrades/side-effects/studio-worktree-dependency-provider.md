# Studio worktree dependency provider

The normal CLI checks a disabled-by-default machine setting before its existing dependency preparation, SQLite smoke check and Husky setup. A verified seed produces a private copy-on-write graph. A clean miss uses checkout-private npm installation. An integrity failure or occupied target stops preparation visibly. Disabled and explicit no-share retain their former paths.

The helper and seed receipt are pinned in the authority of the agent's local configuration. The checkout only supplies its recipe data. The verified graph must be confined to the destination after copying. No seed, native ABI, executable path or credentials are replicated through the worktree ledger.

The new path is synchronous inside the CLI's existing worktree creation lock. The provider has a bounded timeout. A failed staging attempt may leave an inert private staging directory for inspection. It does not proceed to a writable link or remove an unrelated target. Worktree retirement and existing-checkout migration are separate scope.

Independent safety, integration and decision review findings are recorded in the convergence report. The separately invoked external reviewer failed to return findings. The Studio setting stays disabled during the candidate verification.

A disposable APFS volume reported 6,397,952 additional bytes for the verified clone while file-based checkout accounting reported 767,713,280 bytes. The scoped volume benchmark took 9.964 seconds. The normal Studio worktree counter still sums file allocation, so it cannot report these shared physical blocks as reclaimed. Native readiness and the real Git integration fixture passed.

## Change class

Change class: capability — ladder: not applicable: opt-in agent-local worktree.verifiedDependencyStore setting, not a shipped config default, so when it is absent or not true, or sharing is turned off, worktree creation keeps the former dependency path, and removing the setting is the rollback

The installed change-class judge (scripts/lib/change-class.mjs) passes this line on the original base 8b9debb3, on the merge base 08fc2c7c, and on the projected base, which is current main at 08fc2c7c. The switched-off set does not change on any of them: nothing is added and nothing is switched on. An unreadable agent config is not covered by "absent or not true". In that case worktree creation stops with an error and does not fall back to the former path.

## Second-pass review

**Reviewer:** an independent Claude Sonnet 5.5 reviewer, read-only, on 2026-12-06 at head da6881f4 (the 3837 repair crew on the M5)

Scope: the PR's exact changes to tests/integration/instar-worktree-create.test.ts and tests/unit/VerifiedWorktreeDependencies.test.ts, checked against src/core/VerifiedWorktreeDependencies.ts, src/core/InstarWorktreeManager.ts, src/commands/worktree.ts and scripts/verified-worktree-dependencies.py. The review also judged the whole-PR Change class line above.

Concurrence: the reviewer concurs. Neither test file contains a tautology, both clean up their temporary directories, and neither touches real user state. On this Mac both files pass on the exact head, 5/5 and 16/16. Capability is the right class, and the not-applicable route is right because the PR adds nothing to ConfigDefaults, DEV_GATED_FEATURES or GUARD_MANIFEST. The Change class wording above is the reviewer's replacement, which removes an overclaim about config read failures.

Coverage gaps recorded. No source or test code was changed for them:
- The unit test named "explicitly off" exercises only sharing turned off. It does not cover the setting set to false, a non-boolean value, malformed JSON, or an unreadable config.
- The unit test "helper unavailable" has no platform skip, so on Linux it passes through the non-darwin branch, not through the absent-helper branch.
- There are no unit cases for helper integrity failures: a wrong, malformed or missing sha, a helper that is not executable, or a helper that is a symlink.
- The integration case asserts the hook file mode, which the fixture already provides. Only its outcome assertion proves the provider ran. It does not check that native modules were provisioned or that npm ci was skipped.

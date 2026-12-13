# Side-Effects Review — response-review and claim-intercept-response block on exit 0

**Version / slug:** `stop-hook-block-exit0`
**Date:** `2026-12-10`
**Author:** `Echo Bugs (echo-bugs-codex-sessions-refuse-agent-me)`
**Second-pass reviewer:** `Gap Fixes (echo-gap-fixes-go-live), message 00212d8e`

## Summary of the change

The generated response-review.js and claim-intercept-response.js Stop hooks (src/core/PostUpdateMigrator.ts) wrote `{decision:'block', reason}` to stdout and then called `process.exit(2)`. Claude Code and Codex parse a JSON decision only on exit 0; on exit 2 they use stderr as the reason, and stderr was empty. Each hook now writes the same JSON and exits 0 in the write callback (`process.stdout.write(json, () => process.exit(0))`), as scope-coherence-checkpoint and org-policy-gate already do. Named harm prevented (Chief fe2013e8): a block whose reason never reaches the session makes it guess and loop, on both engines.

## Decision-point inventory

Two block decisions, unchanged in when they fire. Only the exit code and the flush of the existing stdout write change.

## 1. Over-block

None. The pass paths are untouched (exit 0, no stdout).

## 2. Under-block

The harm to rule out is a block turning into a let-through. Both engines honour `{decision:'block'}` on exit 0 (Claude Code hook contract; Codex StopCommandOutputWire, noted in src/core/installCodexHooks.ts). Exiting in the write callback means the JSON is fully written before exit on a pipe. Tests run the generated response-review hook with a stand-in server and show the block JSON on stdout with exit 0 on a failed review, and nothing on a pass; the claim-intercept e2e block case now expects the block JSON with exit 0.

## 3. Level of abstraction

The fix is in the two hook templates, where the exit code is chosen.

## 4. Signal vs authority

Unchanged: response-review's verdict comes from the server; claim-intercept's from its local check.

## 5. Interactions

stop_hook_active loop guards are unchanged. Built-in hooks are rewritten on every update by migrateHooks (unconditional writeFileSync of both files), so existing agents get the new files on their next update; a test runs migrate() over old copies and checks both files are rewritten.

## 6. External surfaces

None new.

## 7. Credentials

None touched.

## 8. Rollback cost

Revert the commit; the next update rewrites the hooks.

## Tests

tests/unit/stop-hooks-block-exit0.test.ts (response-review block and pass runs; claim-intercept-response block path text; migrate() rewrites both files). Updated: tests/unit/CoherenceGateHook.test.ts (exit 0 instead of exit 2) and tests/e2e/claim-intercept-lifecycle.test.ts (block case expects exit 0).

## Second-pass review

**Reviewer:** Gap Fixes (echo-gap-fixes-go-live), message 00212d8e, 10 Dec 05:28 PT: CONCUR, no named real harm. Checked: a block stays a block (both engines read the JSON decision on exit 0 and only stderr on exit 2, so these hooks blocked without a reason before and now block with it); both paths write, exit 0 in the write callback and return at once, so no exit comes before the stdout flush even with async pipe writes on macOS; fail-open paths unchanged; migrateHooks always rewrites both files, so existing agents get them on update. One review round, done.

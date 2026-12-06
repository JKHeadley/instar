# Local Verify named retry: whole-file fallback

## Behavior and authority

When the named retry is on and a failed file cannot be selected by name (a file-level or hook error, or a non-assertion failure), the verifier now runs the existing whole-file isolation re-run for that file instead of refusing. That re-run is the same proof every lane used before named retries: the file runs alone on the same checkout and must pass with zero unhandled errors, or the original red stands. Nothing else changes: a quarantined file, an unreadable history, an over-budget named set, a lane exit other than 1, a change-related file and the import-related policy keep their existing refusals. The verdict evaluator and the signed record still decide the result. The record does not mark a fallback re-run as a named retry.

## Risk

A file-level failure that is truly intermittent can now clear on a solo pass, as it could before 2026-11-26. That is the existing accepted risk of the whole-file retry, bounded by the shared re-run budget of three files. Quarantine is checked by file for a fallback, which is stricter than by name.

## State and rollback

No new state or setting. Turning monitoring.localVerify.namedFlakeRetry off still restores the old policy fully. Reverting the commit restores the refusal.

## Second-pass review

**Reviewer:** independent read-only reviewer subagent (fresh context), 2026-12-06 13:35-13:37 Pacific.

Concur. The grouping of the new condition is correct; decideIsolationRerun already bounds the fallback by the shared budget, so the named-only budget check loses nothing. With no selection, isolationRerun takes exactly the legacy whole-file path (lenient re-run unhandled read, one clean solo run, no namedRetry mark), and named mode only makes the lane's own unhandled read stricter. The new unit test reaches the fallback (file-level failure, eligible decision, one integration-rerun call) and the quarantine refusal. Change-related, import-related, unhandled-error and too-many-files refusals still apply. Non-blocking notes taken: the refusal log now names its reason, and the spec states that a mixed set takes the whole-file fallback.

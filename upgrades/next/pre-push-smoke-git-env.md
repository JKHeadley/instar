<!-- bump: patch -->
## What Changed
The pre-push smoke runner (scripts/pre-push-smoke.mjs) now starts Vitest without any GIT_* environment variable. Git runs the pre-push hook with GIT_DIR, GIT_INDEX_FILE, GIT_WORK_TREE and similar set; a test that ran git in its own temporary repository inherited them and acted on the repository being pushed instead. The test setup already removed five of those names inside test workers; the runner now removes all of them before Vitest itself starts. Development tooling only; no agent behaviour changes.

## What to Tell Your User
Nothing changes for you. This removes a cause of changes being refused at publish time by a test that touched the wrong repository.

## Summary of New Capabilities
No new capability.

## Evidence
A car was refused at publish on 2026-12-08 when a smoke-tier test inherited the hook's git variables. Unit tests in tests/unit/scripts/pre-push-scope.test.ts cover both sides: every GIT_* name is removed, and other names (including ones that merely contain GIT) are kept.

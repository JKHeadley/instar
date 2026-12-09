<!-- internal-only -->
# Test lanes build the shared dist/ at most once at a time

## What Changed

`tests/setup/build-dist.globalSetup.ts` now asks a new helper, `tests/setup/distBuildLock.ts`, whether `dist/` is fresh. The helper keeps a stamp of the compiled sources that is written only after a build finishes, and takes an exclusive lock before building, so lanes started side by side in one checkout no longer build `dist/` twice at once or run against a half-built `dist/`. A crashed build is never adopted. New unit test: `tests/unit/dist-build-lock.test.ts`. No product code changes. Test-only.

## Evidence

Full runs were lost to import errors from a half-built or doubly-built `dist/` (seen in nuke-c-min, codex-connect-cli, recovery-installation-lifecycle, conversation-graph-live-fixture, local-verify-lifecycle).

## What to Tell Your User

None — internal change (no user-facing surface).

## Summary of New Capabilities

None — internal change (no user-facing surface).

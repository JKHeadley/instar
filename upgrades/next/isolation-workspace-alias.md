# isolation-workspace-alias

**Bump:** patch

## What Changed

Local Verify's isolation re-run walk now follows the test runner's configured module aliases (the threadline-core workspace package and the supertest wrapper), so a test that imports a workspace package reaches that package's changed source. A bare import of another workspace package, or a subpath of an aliased one, refuses the solo re-run instead of being judged unrelated.

## What to Tell Your User

Nothing to tell. This only affects how the pull-request check decides whether a failed test may be re-run alone; a test that touches one of the project's own packages is now judged correctly.

## Summary of New Capabilities

None. A correction to Local Verify's re-run eligibility.

## Evidence

The changed module, run alone on the real checkout: tests/unit/threadline-core/pair-tools.test.ts and approval-page-pairing.test.ts now reach packages/threadline-core/src/index.ts; fixture cases cover each follow and refuse branch. Throughput found the gap on 13 Dec 2026.

<!-- bump: patch -->

## What Changed

The Needs-you read loads its console models, and the member-loss action loads its preflight types, through fixed import paths. The verifier's import scan can now follow those paths; the retry's other eligibility checks still apply. A console folder other than the packaged one is refused with a fixed reason.

## What to Tell Your User

Nothing changes for you.

## Summary of New Capabilities

No new capability. The verifier's import scan can follow these two imports.

## Evidence

Reproduced on 2026-12-20 by running the verifier's own import scanner (`src/localVerify/runtimeImportGraph.ts` from main) over an export of main's source tree, for the eleven test files that lost their isolated retry between 16 and 20 December.

- Before: all eleven scans stop at `src/server/needsRoutes.ts:252`, the computed console-model import. With only that file changed, ten still stop: nine at `src/server/GraphOwnerMemberLossAction.ts:114` and one at `src/localVerify/localVerifyWiring.ts:604`.
- After (both files changed): ten of the eleven scan to the end, 1,949 to 1,984 files each. The eleventh still stops at `localVerifyWiring.ts:604`, the installed safe-merge loaded by path on purpose, which this change leaves alone.

Whether a past run would have passed on its retry was not measured.

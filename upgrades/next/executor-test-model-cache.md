## What Changed

The automatic fixer's "related tests" check can now read the pinned test embedding-model cache. Every `vitest related` run first loads that model from `~/.cache/instar/test-embeddings-v1`, and the fixer's sandbox blocks reads from the home folder. The setup therefore failed before any test ran, and the check rejected the fix with "no tests". On 29 Nov this was the first attempt ever to reach that check, and it was rejected this way. Confined check runs now get that one folder as read-only, plus `INSTAR_TEST_EMBEDDING_CACHE` pointing at it. Writing to it stays blocked, and the rest of the home folder stays unreadable.

## What to Tell Your User

The automatic fixer can now finish checking a fix that changes source code. Before this, every such fix was rejected by a setup problem before its tests ever ran.

## Summary of New Capabilities

None. This is a fix to an existing check.

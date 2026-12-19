# Health Check Review

**Change class:** correction — corrects: observed: a Studio health request occupied the event loop for 6907 ms while the handler performed synchronous storage checks — surface: the health endpoint and its app storage diagnostics

## What this composition holds

One member, [app storage diagnostics](app-health-cache.md), covers the route, both stores, media replication counts and tests. The [plain language summary](app-health-cache.eli16.md) describes the visible change.

## Decision points

Only signed-in requests start a shared refresh. The first read has a deadline and stale data expires.

## Self-action

The change reads local diagnostics and writes no persistent state.

## Signal vs authority

The cache provides information only. The existing live checks continue to decide readiness.

## Multi-machine posture

Each server keeps its own observations. The pool still asks the same peers.

## Rollback cost

Reverting the member restores synchronous measurement without a data conversion.

## Seen before

Searched: Git history for health changes in src/server/routes.ts and the history of src/core/AppMediaStore.ts through d7e9249a.
Found: 2026-12-04, #4245 (727f0c55fd) moved job health reads off the request thread and shared the results.
Differs: This correction covers conversation and media files. A slow count can expire without changing the server's live readiness decision.

## Second-pass review

**Reviewer:** Echo Ladder Operations (echo-ladder-operations)

Operations reviewed the storage and route changes in d82382e7 and accepted the amended code and regression tests in a16fe671. The shared wait ends after 250 milliseconds even if a read stalls. Failed batches drain every outstanding file check before retry. Operations verified the date-only update in a89fefa0. The four focused test files and mock Pi checks passed on 56ee337f.

# Side-Effects Review — Group: a failed main-head read is retried once

**Version / slug:** `group-main-head-read-retry-once`

**Change class:** capability — ladder: not applicable: no config flag, a failed main-head read is retried once five seconds later while the head stays unknown, under the same pass and lease

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| src/localVerify/StatusReconciler.ts: a failed main-head read is still passed on as unknown at once, then read again once after RECONCILER_LIMITS.mainHeadRetryMs (5 s); the retry reads and writes only while not stopped, no newer pass has read main, the service head is still null and the serving lease bound before the failed read still holds; tests/unit/localVerify/StatusReconciler.test.ts adds nine cases and two harness seams | main-head-read-retry-once.md | the touched test file and the importers of StatusReconciler.ts through Turns; receipts named in the description |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; one retry per failed pass read, never chained.

## Signal vs authority
No authority added.

## Multi-machine posture
Per-machine reconciler, as before.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** open and closed PRs naming noteMainHead or the main head read; the reconciler's failed-read test
- **Found:** none in PRs; mhk1 (a0c72191) kept a cached head and mhk2 (ccf2f852) could write a late answer over a newer head, both held by Ladder Operations before publication
- **Differs:** no cache, and the retry writes only under the same pass, a still-unknown head and the same lease

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. This is the one consolidated edit under the failure table agreed with them (5e0d539c), after they held two earlier drafts. On b88d696a they verified the bundle, parent f8b0d0d5, tree 762f0385 and the code diff, and found that the retry checks the original lease, the pass sequence, the stop state and the unknown service head before reading and again before writing, and that the nine cases plus the null repair projection cover the agreed table (26582595). Their stated limit: a source review only.

# Side-Effects Review — Project Momentum step 1, slice S1 (storage and read)

**Version / slug:** `project-momentum-s1-storage`
**Date:** `2026-11-28`
**Author:** `echo (Project Momentum session)`
**Second-pass reviewer:** `independent reviewer subagent (no author context), 2026-11-28 15:55 PT, on head 2277cf2f; see Second-pass review below`

## Summary of the change

This is the first build slice of docs/specs/project-momentum-registry-additions.md (converged in 6 rounds, approved). It adds:

- the `project-momentum-record` replicated kind (CoherenceJournal tables, server.ts registration, JournalSyncApplier flag path, reconciler allowlist);
- pure record types and validators (`ProjectMomentumRecords.ts`) and a pure fold (`ProjectMomentumFold.ts`);
- a complete union reader (`ProjectMomentumUnion.ts`);
- a read-only route, `GET /work/projects/:key/momentum`;
- a backup entry and config starting values.

Tier 2, because it adds a new replicated kind. Size: 5 new source files, edits to 7 existing ones, 4 test files. Effort: one spec convergence (6 rounds) and one independent post-cap read before this slice.

## Decision-point inventory

- **Writer role per record type** (envelope validator): an invariant over an enumerable domain. It refuses a replica whose type and writer don't match the spec's table.
- **Derived `done` / `checkAccepted`** (fold): deterministic derivation from records. It is not a judgment, and nothing acts on it in this slice.
- **Route viewer** (owner/bearer vs others): reuses `needsViewer`, the existing Work page rule.

Nothing in this slice wakes, pauses, judges or throttles.

## 1. Over-block

- A session can't write `status: done` or `checkAccepted`. That is intended (§3.1).
- An evidence type outside the closed list is refused. That is intended (§4.1, "adding a type takes a reviewed change"). A wait with only a note is accepted. A missing `evidence` field counts as an empty list.
- Field caps refuse oversized titles and results. The caps match the Chief of Staff's own order of magnitude, and the error names the limit.

No issue identified beyond these intended refusals.

## 2. Under-block

- The tree byte budget (§1 Bounds, paging under the 80 KB line cap) is not enforced in this slice, because there is no write route yet. It lands with the write routes in S2.
- Cross-project dependency edges are not evaluated as waits yet (S3/S4). The fold treats an edge to an unknown node as not local and not blocking. This is stated in the code.

## 3. Level-of-abstraction fit

The storage follows the existing small replicated store pattern (OwnedRepo/WorkCard). The union read mirrors the Chief of Staff's complete read. The route sits beside the Work page project routes and reuses their viewer rule. No parallel gate is introduced.

## 4. Signal vs authority compliance

Reference: docs/signal-vs-authority.md. This slice holds no blocking authority over agent behavior. The validator refuses malformed records at the storage boundary, the same as every replicated store's schema. The fold produces signals (`runnable`, `inCycle`, `done`) that no code acts on yet. The read route only reads.

## 4b. Judgment-point check

No competing-signals decision point is added in this slice. The judgment points in the spec (wait real, node done, stall wake) arrive in S3 to S6, with their floors and arbiters.

## 5. Interactions

- `CoherenceJournal` gains one kind. Every per-kind table is updated, and the advert key list test is updated.
- Store emission is gated by `projectMomentum.enabled === true`, and nothing emits yet.
- `BackupManager` adds the kind's files, following the same rule as work cards.
- `migrateConfig` adds starting values only when they are missing. It is idempotent and never writes `enabled`.
- No shadowing or double-firing: this slice adds no tick or hook.

## 6. External surfaces

- One new route, `GET /work/projects/:key/momentum`. It returns 503 while off. The owner gets the full view from the paired app session or the PIN-unlocked dashboard session. A bearer agent token gets the neutral view only (structure and status, no free text a session wrote), as spec §7 Read requires. Anyone else gets an explicit 403 `momentum-not-permitted`, never an empty answer that looks complete.
- The new kind appears in this machine's journal advert, with lastSeq 0 while off. Older peers ignore unknown kinds (`JournalSyncApplier` returns early for a kind outside `JOURNAL_KINDS`).
- The config file gains a `projectMomentum` block of starting values.

## 7. Multi-machine posture

Unified. Records replicate through the new journal kind. The read folds the union of the own journal and every peer stream present on disk, and reports `complete: false` with a reason when any part can't be read, or when `multiMachine.stateSync.projectMomentum` is switched off (`sync-off`). Limit, stated in the code: a peer whose stream never arrived is not detected yet; a later slice compares against the pool roster. The peer-stream reader is only built when the feature is on, so nothing runs at boot while it's dark. No machine-local state is added. The union reader is built at boot, so switching the feature on while the server runs makes the route answer `complete: false` (`read-failed`) until the next restart. That direction is safe.

## 8. Rollback cost

The flag is off by default, so nothing is written. Rolling back the code removes the kind. Journal files for it exist only where the feature was switched on, and older readers ignore them. The config block is inert without the code. No data migration is needed.

## Second-pass review

Reviewer: independent reviewer subagent with no author context, 2026-11-28 15:55 PT, reviewing PR #4078 at head 2277cf2feb48b79d6fb5068e101613a0be38769d.

Verdict: Concern raised. Ten findings, all addressed in the commit that follows:
1. A bearer token got the full free text. It now gets the neutral view (`neutralView()`), and the owner session gets the full view.
2. Non-owners got `complete: true` with no momentum, which looks like an empty project. They now get an explicit 403 `momentum-not-permitted`.
3. A session-written `accept-check` could set `checkAccepted`. The fold now requires `writerRole === 'judge'`, and a test covers it.
4. The sync kill switch was ignored. With replication off the answer is now incomplete (`sync-off`), and a test covers it.
5. "Complete" overclaimed. The limit (a peer stream that never arrived) is now stated in the code and in section 7.
6. Completeness was checked before the load. It is now checked after.
7. The peer-stream reader was built at boot while dark. It is now built only when the feature is on.
8. Unknown body fields were replicated. Only the validated body is replicated now, and a test covers it.
9. A wait with no `evidence` field was refused. A missing field now defaults to an empty list, and a test covers it.
10. The artifact's reviewer line and section 6 are corrected.

Reviewer's confirmations: writer role re-checked on every replica; session can't write `done`/`checkAccepted`; `rotateKeep: 0` matches the work-card precedent; the migration never writes `enabled`; every journal table carries the kind; the route is 503 when off.

Re-check by the same reviewer (16:00 PT) on the uncommitted fixes: findings 1 to 9 were fixed correctly. It raised one new concern. A dashboard session was refused, and the artifact claimed otherwise. Fix: the PIN-unlocked dashboard session (`res.locals.dashboardScopedSession`) now gets the full view, with a test, and the wording is corrected. It also flagged two Low side effects. First, switching the feature on at runtime needs a restart, which is now stated in section 7. Second, an agent without an auth token treated every caller as bearer. A missing token now means no bearer.

Final verdict, same reviewer, 2026-11-28 16:00 PT, on the complete fix set: **Concur with the review.**

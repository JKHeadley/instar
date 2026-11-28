# Side-Effects Review — Project Momentum step 1, slice S1 (storage and read)

**Version / slug:** `project-momentum-s1-storage`
**Date:** `2026-11-28`
**Author:** `echo (Project Momentum session)`
**Second-pass reviewer:** `not required (no decision point acts in this slice; see section 4)`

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
- An evidence type outside the closed list is refused. That is intended (§4.1, "adding a type takes a reviewed change"). A wait with only a note is accepted.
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

- One new route, `GET /work/projects/:key/momentum`. It returns 503 while off, and only the owner or bearer gets data.
- The new kind appears in this machine's journal advert, with lastSeq 0 while off. Older peers ignore unknown kinds (`JournalSyncApplier` returns early for a kind outside `JOURNAL_KINDS`).
- The config file gains a `projectMomentum` block of starting values.

## 7. Multi-machine posture

Unified. Records replicate through the new journal kind. The read folds the complete union of the own journal and every peer stream, and reports `complete: false` with a reason when any part can't be read. No machine-local state is added.

## 8. Rollback cost

The flag is off by default, so nothing is written. Rolling back the code removes the kind. Journal files for it exist only where the feature was switched on, and older readers ignore them. The config block is inert without the code. No data migration is needed.

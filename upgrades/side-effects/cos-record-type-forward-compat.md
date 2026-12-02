# Side-Effects Review — Chief of Staff records: store and ignore an unknown record type

**Version / slug:** `cos-record-type-forward-compat`
**Date:** `2026-11-28`
**Author:** `echo (Jobs, Projects and One Source of Truth), CMT-2419`
**Second-pass reviewer:** `fresh Codex (GPT family) read-only reader, two reads (see the end of this file)`

## Summary of the change

`chiefOfStaffRecordStoreSchema.validate` (`src/core/ChiefOfStaffStore.ts`) now returns a bare `{ recordType }` for a record type this build does not know, provided the type is at most 64 characters and matches the existing `UNKNOWN_EVENT_RE` (lower-case words joined by hyphens), instead of returning `null`. A null makes `JournalSyncApplier` mark the writer's whole peer stream suspect and stop the batch at that entry; the next pull resends the same entry, so one new record type froze all Chief of Staff replication from that writer on every older machine, and on every machine after a rollback. Four reviewers of the roster-inventory spec found this independently. Tier 1: 1 source file (14 lines), 3 test files. Two existing tests asserted the old rejection: the schema case in `tests/unit/ChiefOfStaffStore.test.ts` (updated to the new contract, still rejecting a malformed type), and `tests/integration/chief-of-staff-replication.test.ts`, which used the type `bogus` only to provoke a schema rejection (now provoked with the malformed `Bogus!`, keeping its check that a non-accepted outcome carries no seq). One review read; first commit attempt.

## Decision-point inventory

- `chiefOfStaffRecordStoreSchema.validate` unknown-recordType branch — modify — store-and-ignore a bounded unknown type instead of rejecting it; malformed types are still rejected and known types are validated unchanged.

---

## 1. Over-block

No longer rejects a bounded unknown record type. A malformed type name (upper case, underscores, digits, leading or trailing hyphen, over 64 characters, or not a string) is still rejected, as before. A future record type whose name needs digits would be rejected by an older build; none exists today, and `UNKNOWN_EVENT_RE` is the same rule already used for forward-compatible lifecycle events.

## 2. Under-block

Merge-level guards close the key-collision routes the independent reader found. An unknown record's key must start with its own type name, and that name must not be a reserved prefix used by any known record (`RESERVED_KEY_PREFIXES`). The validator rejects, as malformed, a known record or a delete whose key is in a namespace only an unknown type may own. No builder writes one, so this rejects nothing legitimate, and an unknown put can never share a key with a known record in the per-origin peer merge or in any fold that reads the union directly (`foldBindingState` lifecycle events, `foldProjectCheckState`). `latestPerKey` also never lets an unknown type win, as a second guard. Three residuals remain, and none is reachable through the record builders:

- A delete under a non-tree key is still normalised to a tree tombstone. This pre-dates the change; a malformed same-origin delete at a binding key could displace that binding in the per-origin peer merge. Closing it needs a change in `ReplicatedPeerStreamReader` and belongs to CMT-2420's stream-hardening work.
- A known record that a direct writer already persisted under an unknown-namespaced key is still applied by its own machine, but is now refused by upgraded peers. A peer reading that row for the first time stalls at it, as with any malformed record. No builder writes such a key, so this is a legacy direct-writer case.
- A direct journal writer that bypasses the builders and emits an unknown type now gets `accepted` instead of `schema-rejected`. Every builder puts its literal discriminator last (now tested), so ordinary input cannot do this.


A buggy local writer that emits a misspelled but well-formed type is now stored and ignored instead of being schema-rejected at emit time. Nothing reads it, so the only effect is a few bytes in the stream; the emitter's `dropped:schema` signal no longer fires for that one case. Every builder in the codebase emits a known type.

## 3. Level-of-abstraction fit

The fix is in the receiving validator, the one place that decides whether a record poisons the stream, and mirrors the existing forward-compatible rule for unknown lifecycle events in the same function.

## 4. Signal vs authority compliance

No authority added or removed. The validator stops treating "not recognised" as "invalid", which removed a brittle hard stop from replication. Readers keep selecting records by exact type.

## 4b. Judgment-point check

No competing-signals decision point.

## 5. Interactions

Every Chief of Staff fold selects records by exact `recordType` (`ChiefOfStaffStore.ts` folds, `ChiefOfStaffLoop` summaries), so a bare unknown record is never read; a new unit test checks `foldBindingState` and `boundProjects` are unchanged by one. `latestPerKey` keys on `recordKey`; an unknown record keeps its own key and cannot shadow a known one unless a writer reuses a known key, which no writer does. Delete handling (`op: 'delete'`) is unchanged and runs first.

## 6. External surfaces

None for users. Replication between an agent's own machines becomes tolerant of newer record types.

## 7. Multi-machine posture (Cross-Machine Coherence)

This is the point of the change: replicated (`chief-of-staff-record`, via the existing journal sync). It makes the replicated stream forward-compatible, so mixed-version pools and rollbacks no longer stall it. It must ship before any new Chief of Staff record type is emitted. **Status surfaces:** none changed.

## 8. Rollback cost

Revert the commit. A reverted build goes back to rejecting unknown types, which matters only if a newer type has been emitted meanwhile; none is emitted today.

## Second-pass review

Reviewer: fresh Codex (GPT family), read-only and static, no author context beyond the change summary.
- Read 1, CONCERN: an unknown put at a known key could win `latestPerKey` or the per-origin peer winner and hide a binding (blocker); builders could have their type overridden (should-fix). Both are fixed and tested.
- Read 2, CONCERN: a schema-valid known record placed at an unknown-namespaced key could be displaced. Fixed: `latestPerKey` ignores known records in unknown namespaces, with a test. Its two should-fixes are recorded as the residuals above.
- Read 3, CONCERN: the namespace guard covered only `latestPerKey`, while lifecycle and check folds read the union directly, so a newer unknown put could displace an owner pause in the peer merge. Fixed at the validator: known records and deletes in unknown namespaces are rejected as malformed, with tests. The doc should-fix is applied: the raw entry stays on disk, and readers see only the bare type.
- Read 4, CONCERN: the namespace guard coerced `recordType` with `String()`, which throws on `{"toString":null}` and would discard a valid replication prefix. Fixed: there is a `typeof` check before membership, in both the validator and `latestPerKey`, with a test. Its should-fixes are applied: the legacy direct-writer residual is documented; the integration rejection test is now provoked by the type guard alone; and a test checks that an accepted unknown put is followed by a known record whose sequence advances.

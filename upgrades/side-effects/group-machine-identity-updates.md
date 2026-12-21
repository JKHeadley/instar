# Side-Effects Review — Group: machine identity updates

**Version / slug:** `group-machine-identity-updates`

**Change class:** correction — corrects: observed: a review found that updates to a machine's stored identity records were not applied in one consistent order in every case — surface: ordinary machine identity updates are numbered, an interrupted update resumes when its records agree, and an update whose completion could not be confirmed says so

## Summary of the change

Ordinary updates to a machine's stored identity records are numbered. An interrupted update resumes when its records agree; otherwise updates can stop for repair. Tier 1 requires independent review and a passing focused screen on the replacement before issue.

## Composition

The single member is upgrades/side-effects/machine-identity-updates.md, with its plain record upgrades/side-effects/machine-identity-updates.eli16.md and its release fragment upgrades/next/machine-identity-updates.md.

## Decision-point inventory

- `IdentityFence.commitIdentityFence` — add — refuses an update prepared against an older state.
- `IdentityFence.assertIdentityFenceCurrent` — add — refuses a write that a newer update replaced.
- `IdentityStore` — modify — resumes a pending update when its records agree, and can refuse further updates otherwise.
- `AppRecordSignatures.identityKeyLookup` — modify — reads the key history again after a numbered update.
- `BackupManager` — modify — keeps the local update records out of snapshots and restores, including explicit file and directory selections.

## 1. Over-block

Updates can stop while the numbering is damaged or unfinished, until the store has been repaired.

## 2. Under-block

Edits made by hand are not numbered. An urgent update can go ahead without a number when the numbering cannot be used.

## 3. Level-of-abstraction fit

The order is kept in the store, the only writer of these files.

## 4. Signal and authority

It adds refusals and grants no new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The decisions compare numbers and digests. No threshold or model call is added.

## 5. Interactions

It runs under the store's existing writer lock and after its existing recovery.

## 6. External surfaces

No route or setting. One small folder beside the store, and a warning on a result whose completion could not be confirmed.

## 7. Multi-machine posture

Machine-local. Each machine numbers its own updates.

## 8. Rollback cost

Stop every writer, reconcile pending work and keep a consistent snapshot of the store before reverting.

## Unbounded self-action

unbounded-self-action: n/a. This change orders caller-initiated writes and filters files during existing backup and restore requests. It starts no background action and schedules no retries.

## Conclusion

The machine keeps its own update records. A routine backup cannot replace the consistent copy required for a rollback. No live run.

## Evidence pointers

tests/unit/IdentityStore.test.ts and tests/unit/stage-b-evidence-code-binding.test.ts cover the store and its classified dependencies. tests/unit/BackupManager-threat-shaped.test.ts and tests/integration/file-routes-never-served-walk.test.ts cover snapshot and restore boundaries.

## Seen before

- **Searched:** main's history of src/core/IdentityStore.ts and src/core/AppRecordSignatures.ts, and pull requests in every state that name the identity store.
- **Found:** 2026-08-31, #1997 (machine identity recovery), 2026-10-10, #2159 (lease renewal, with changes to the store), 2026-11-01, #2546 (signed records for app messages) and 2026-12-09, #4462 (machine-local pairing policy).
- **Differs:** those changes added recovery, lease and signature behaviour. None of them numbers the updates to the stored identity.

## Second-pass review

**Reviewer:** Operations and Token Pacing, independent reviewers of the backup correction

Identity reviewed the original store change, its dependencies and the reports of the original focused screen. Two earlier versions were sent back and corrected with tests.

Operations verified the unchanged integration walk, reviewed snapshot and restore behavior and checked both path spellings, case differences and sibling controls on POSIX and Windows path models. All 192 isolated comparisons matched expectations. The reviewer concurred with the correction for focused testing. Full verification remains required.

Token Pacing checked the snapshot and restore tests against both implementations. The original failed two cases and the correction passed all five. The review also covered the additional temporary and stale lock filenames now included in the correction. The full integration walk remains required.

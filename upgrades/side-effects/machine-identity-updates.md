# Machine identity updates side effects

**Change class:** correction — corrects: observed: a review found that updates to a machine's stored identity records were not applied in one consistent order in every case — surface: ordinary machine identity updates are numbered, an interrupted update resumes when its records agree, and an update whose completion could not be confirmed says so

Tier 1. Runtime files: src/core/IdentityFence.ts (new), src/core/IdentityStore.ts, src/core/AppRecordSignatures.ts and src/core/BackupManager.ts. The backup filter keeps update records local to the machine. src/data/stageBCertifiedSet.ts classifies three dependencies as excluded, each with a reason; the certified files and their fingerprint are unchanged. The classifier's risk floor is 2 for one reason, a new exported error class. The lower tier is declared under the rule for changes below the floor: a green focused screen and a non-author review.

- **Over-block.** With damaged, unreadable or unfinished numbering, updates can stop until the store has been repaired.
- **Under-block.** Ordinary updates that go through the store are numbered. Edits made by hand are not, and an urgent update can go ahead without a number when the numbering cannot be used.
- **Layer and authority.** The order is kept inside the store, the one place that writes these files, under its existing writer lock. It adds refusals and no new power to act. See docs/signal-vs-authority.md.
- **Interactions.** The store's existing recovery at start runs first. The cached history of keys is read again when a numbered change is seen.
- **External surfaces.** No route or setting changes. A small folder, state/identity-fence, is added beside the store. Results can carry a warning that an update was made and must not be repeated.
- **Multi-machine posture.** Machine-local: each machine numbers its own identity updates. Nothing new is sent to other machines.
- **Rollback.** Stop every writer, reconcile pending work and keep a consistent snapshot of the store before reverting. Old and new versions writing to one store at the same time were not tested.

## Seen before

- **Searched:** main's history of src/core/IdentityStore.ts and src/core/AppRecordSignatures.ts, and pull requests in every state that name the identity store.
- **Found:** 2026-08-31, #1997 (machine identity recovery), 2026-10-10, #2159 (lease renewal, with changes to the store), 2026-11-01, #2546 (signed records for app messages) and 2026-12-09, #4462 (machine-local pairing policy).
- **Differs:** those changes added recovery, lease and signature behaviour. None of them numbers the updates to the stored identity.

# Side-Effects Review — A Directory Time Read in the Same Clock Tick as a Change Is Not Trusted

**Version / slug:** pending-inject-racy-directory-stamp
**Date:** 2026-12-18
**Author:** Echo, Small Failures
**Second-pass reviewer:** Throughput (non-author)
**Change class:** capability — ladder: not applicable: no config flag, the change only makes the existing per-file check run when a directory time is too recent to prove nothing changed

## Summary of the change

Tier 1. PendingInjectStore's tombstone projection skips its per-file checks when the pending-injects folder's stamp (device, inode, size, change time, modification time) is unchanged since the last pass. Linux advances file times once per clock tick (about 4 ms). So a replacement made in the same tick as the previous pass can leave the folder's times as they were, and the changed tombstone is never reread. On 18 December this made two of the store's tests fail on the Linux test machine: "rereads only changed tombstone bytes after another store changes the directory" and "reconciles a concurrent replacement even when the same pass repaired another file".

- `src/core/PendingInjectStore.ts` `directoryStamp`: when the newer of the folder's change and modification times is within 2 seconds of the moment it is read, the stamp carries no revision. The next pass then checks every tombstone's own stamp (a file status read, no open), as it already does whenever the folder changed. Older folder times keep the fast path. This is git's "racily clean" rule applied to one folder.
- `tests/unit/pending-inject-store.test.ts`: a new test changes a tombstone in place, which never moves the folder's times on any platform, and sets the file's time explicitly, so it does not depend on the clock's granularity.

## Decision-point inventory

- `directoryStamp`: one decision changed (when a folder stamp may serve as a revision). The per-file check, the repair and the record, clear and replay paths are unchanged.

## 1. Over-block

None. Nothing is refused; at most one more round of per-file status reads runs.

## 2. Under-block

A folder time older than 2 seconds is still trusted, as today. A change in the same tick as such an older time cannot exist, because that time would have moved.

## 3. Level-of-abstraction fit

The rule sits in the one function that builds the folder stamp.

## 4. Signal vs authority compliance

No authority change. Deliveries and tombstones are decided exactly as before.

## 4b. Judgment-point check (Judgment Within Floors standard)

Deterministic: a fixed 2-second window against the wall clock.

## 5. Interactions

- Within 2 seconds of any change to the folder, each pass does one file status read per tombstone instead of none. The folder holds one tombstone per recent delivery, so this is a small number of reads, for a short time.
- If the wall clock steps backwards, the window can last longer than 2 seconds; the result is still only the per-file check, never a skipped one.

## 6. External surfaces

None: no route, config, storage format or network call.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Each machine's server reads its own folder. No shared state or wire format changes. This is not a verifier change.

## 8. Rollback cost

Revert the commit. No state or config to undo.

## Migration parity

No agent-installed file, config default, template or hook changes.

## Unverified, stated plainly

The focused screen ran on the Mini, a Mac, whose finer times do not show the Linux failure. The Linux check runs after publication, on the public tree (Scaling, 18 December).

## Seen before

- **Searched:** upgrades/side-effects for pending-inject reviews.
- **Found:** 2026-06-05 (pending-inject-durability, #887) and 2026-12-04 (limit-pending-inject-file-reads, #4238).
- **Differs:** Those added the store and the folder-stamp fast path. This one stops trusting the stamp when the folder time is too recent to prove nothing changed.

## Second-pass review

**Reviewer:** Throughput, 18 December 2026 (Chief 0c23d2a9 named the reader). CONCUR 63a01d7d on pis1 4a940fa1 (diff 3275c49d), a static read. Qualification noted: an in-place write to the same inode can collide within one write as well, not only after two replacements; production writes are atomic replacements.

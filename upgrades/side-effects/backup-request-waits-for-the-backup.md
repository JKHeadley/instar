# Side-Effects Review — a backup request waits for its backup

**Version / slug:** `backup-request-waits-for-the-backup`
**Date:** 2026-12-20
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: a request for a backup answered 408 after 30 seconds while the backup went on and succeeded — surface: how long POST /backups waits before it answers, with no change to the backup itself
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: one entry in an existing table, with a test; a revert undoes it and nothing stored changes.

POST /backups answers when the copy is finished. The general limit for a request is 30 seconds. After that the server answered 408, and the copy went on and succeeded. A caller could only think that it had failed.

Six backups on the Mac Studio on 2026-12-20, from the start time in their names to their finished manifests: 24, 31, 67, 74, 78 and 104 s. Five of the six were longer than the limit; how many of their callers got a 408 was not recorded.

The route now has 15 minutes, the same as installing an update, or the configured general limit where that is longer.

## Decision-point inventory

None.

## 1. Over-block

None. Fewer requests are cut off.

## 2. Under-block

**A backup that hangs** now holds its request for up to 15 minutes before the 408, where it was 30 seconds. The copy itself had no limit before and has none now.

## 3. Level-of-abstraction fit

The table in middleware.ts exists for routes that take longer than the general limit.

## 4. Signal vs authority compliance

No authority added.

## 5. Interactions

- **The same prefix** also covers the list of backups and the restore. The list answers at once as before. A restore copies files back and may also need longer.
- **A second request during a copy** already waits for the same copy and gets its result.
- **A caller with its own shorter limit** still gives up by its own clock.

## 6. External surfaces

POST /backups answers with the finished backup where it answered 408 before.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: each server backs up its own state directory, and this limit is about its own request.

## Self-action

unbounded-self-action: none; no new controller, loop or timer.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the request time limits in middleware.ts and the history of POST /backups
- **Found:** the same fault in POST /updates/apply on 2026-11-21, corrected with its own entry in the same table
- **Differs:** this is the backup route; the general limit of 30 seconds stays for every route without an entry

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.

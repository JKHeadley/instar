# Booking Verdict

**Version / slug:** planned-gap-booking-verdict
**Date:** 2026-12-19
**Change class:** correction — corrects: observed: on 2026-12-19 the helper reported PG-studio-cov4794-0855 as binding while the dispatcher ignored it for spacing — surface: scripts/local-verify-book-gap.mjs book

## Summary of the change

The booking command now tells operators when a saved maintenance window will be ignored and gives the reason.

## Decision-point inventory

A refused write keeps its original result. After a successful write the command reads the same classified list as the dispatcher. Success requires an unreleased matching ID and creation time with a readable record.

## 1. Over-block

A concurrent release or an unreadable record can prevent confirmation. Check the list before trying again.

## 2. Under-block

A single approval can pass while spacing blocks the gap. The list checks all rows together. A later approval or release can still change the result.

## 3. Level-of-abstraction fit

The command uses the existing store without duplicating policy.

## 4. Signal vs authority compliance

The dispatcher decides. The command reports that decision at the time of the read.

## 4b. Judgment-point check

unbounded-self-action: none. There is one read after the write and no retry.

## 5. Interactions

The saved row stays in place. A second attempt with the same ID still fails.

## 6. External surfaces

The local booking command exits 1 for a stored but ignored booking. It preserves the booking details and daily totals.

## 6b. Operator-surface quality

Operators see stored=true and the specific reason under binding.reason. They can inspect the list without making a second booking.

## 7. Multi-machine posture

The change uses the local record for both local and peer bookings. No peer protocol changes.

## 8. Rollback cost

Revert the script and check the classified list manually.

## Migration parity

The package supplies the script directly. No state or settings migration is required.

## Unverified, stated plainly

The isolated command test exercises a real store. It does not book a live window.

## Seen before

- **Searched:** The booking command, the planned gap store and the dispatch tests.
- **Found:** 2026-12-12 change #4616 introduced the spacing check in the dispatcher.
- **Differs:** The command now checks the result across all bookings after the write.

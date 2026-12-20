# Booking Verdict Group

**Version / slug:** planned-gap-booking-verdict
**Date:** 2026-12-19
**Change class:** correction — corrects: observed: on 2026-12-19 the helper reported PG-studio-cov4794-0855 as binding while the dispatcher ignored it for spacing — surface: scripts/local-verify-book-gap.mjs book

## What this composition holds

One booking command correction and its regression test. See planned-gap-booking-verdict.md.

## Decision points

The saved booking must appear in the active list before the command reports success.

## Self-action

unbounded-self-action: none. No retries or scheduled work.

## Signal vs authority

The existing store supplies the decision.

## Multi-machine posture

No machine changes its admission rules.

## Rollback cost

Revert the command and its test together.

## Seen before

- **Searched:** The booking command, the planned gap store and the dispatch tests.
- **Found:** 2026-12-12 change #4616 introduced the spacing check in the dispatcher.
- **Differs:** The command now checks the result across all bookings after the write.

## Second-pass review

**Reviewer:** Ladder Operations (echo-ladder-operations)

On December 19, 2026, Ladder Operations verified that the booking list and the dispatcher apply the same spacing rule. In an isolated store, the command accepted a booking exactly ten minutes after the previous window ended. At nine minutes it saved the booking but exited with code 1 and reported `too-soon-after-own-gap`. It also refused a duplicate ID.

The source review covered commit `2639b147` (message `26753cb1-8de7-458a-8917-0e0dd24ddf48`). The command and integration test are unchanged from that review. Operators still need to check the effective booking after each request.

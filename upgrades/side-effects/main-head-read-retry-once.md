# Side-Effects Review — A Failed Main-Head Read Is Retried Once

**Version / slug:** main-head-read-retry-once
**Date:** 2026-12-19
**Author:** Echo, Small Failures (from the Chief of Staff's e1caa5d6 and 044cf776, Ladder Operations' holds 7b74db01 of mhk1 and 498b8c6e of mhk2, the joint failure table 5e0d539c, and Turns 3a8df135)
**Second-pass reviewer:** to be named after the non-author review
**Change class:** capability — ladder: not applicable: no config flag, a failed main-head read is retried once five seconds later while the head stays unknown, under the same pass and lease

## Summary of the change

src/localVerify/StatusReconciler.ts:

1. **`RECONCILER_LIMITS.mainHeadRetryMs = 5_000`,** with a comment giving the incident.
2. **Each pass's main-head read takes a sequence number (`mainReadSeq`).** The failed result is passed to `noteMainHead(null)` at once, exactly as before, so the service clears its head and every invalidation runs.
3. **The serving lease is bound before the read** (`servingLease()`: held, with a non-null epoch and holder; an unreadable or unknown part gives none).
4. **On a failed read with no retry pending,** `scheduleMainHeadRetry`:
   - with no serving lease, audits `main-head-read-retry-skipped` with reason lease-unknown and schedules nothing;
   - otherwise sets one timer through the existing `setTimer` seam.
5. **`mainRetryBlocked` is checked when scheduling, when the timer fires and again after the read.** It returns the first reason that applies:
   - stopped: the reconciler stopped, or there is no service;
   - superseded-pass: a newer pass has read main;
   - service-head-set: the service head is no longer null, because something installed a newer head;
   - lease-changed: the lease is not held, or its epoch or holder differs from the bound one, including the same holder reacquiring.
   A blocked retry audits `main-head-read-retry-skipped` with that reason. It does not read if blocked at the timer, and does not write if blocked after the read.
6. **An unblocked answer** is audited as `main-head-read-retried` (ok true or false). Only a good one calls `noteMainHead(head)`. A retry never schedules another.

Why: on 19 Dec at 13:34:35 one GitHub ref read timed out after 10 s, the head stayed unknown for the whole 60 s interval, health reported mainHead=none, and S215 stopped before launch (Turns 3a8df135).

Two earlier drafts were held by Ladder Operations before publication.
- mhk1 (a0c72191) kept the last head inside LocalVerifyService. That cached head reaches the status projection's repair authorization, and it had no cap over time (7b74db01).
- mhk2 (ccf2f852) retried without these guards, so a late answer could overwrite a head the service installed meanwhile (498b8c6e).

This version is the one consolidated edit agreed in the joint failure table (5e0d539c). LocalVerifyService is unchanged.

tests/unit/localVerify/StatusReconciler.test.ts keeps 'a failed main-head read is passed on as unknown (the service clears its head)' unchanged.

Its harness gains two optional fields whose defaults keep every existing case as before:
- `svcHead`, the fake service's own head, which otherwise mirrors GitHub's answer;
- `mainRead`, a deferred main read.

A new describe block at the end of the file holds nine cases, one per row of the joint table:
1. A good retry after 5 s restores the head.
2. A second failure leaves the head unknown, with no further retry, even 200 s later without a pass.
3. A newer pass supersedes a pending retry.
4. A head the service installed before the timer survives, and no read is made.
5. A head the service installed while the read was deferred survives, and the late answer is not noted.
6. A lease lost before the timer: no read.
7. An epoch change during the read, with the same holder: no write.
8. An unknown epoch at the failed read: no retry is scheduled.
9. A stop before the timer (no read), and a stop during the read (no write).

The service side, that a null head leaves repair pending, stays covered by statusProjection.test.ts:109 and mainHealth.test.ts 'a failed main-head read clears the current head, so the repair exception has nothing to match', both unchanged.

No test is deleted, skipped or relaxed.

## Decision-point inventory

- the retried read's result — invariant; basis: external-constraint; evidence: it is a fresh GitHub read, written only while the service head is still unknown and under the same serving lease and pass as the failed read, through the same noteMainHead path as a pass read.

## 1. Over-block

None.

## 2. Under-block

None. Between the failed read and a good retry the head is unknown, as it was before for the whole interval.

## 3. Level-of-abstraction fit

The retry lives where main is read; the service that interprets the head is untouched.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

- A pass read that starts before the retry fires supersedes it, through the sequence check.
- Any service-side head install (LocalVerifyService.ts, the paths Ladder Operations named at :2966, :3383 and :7965) blocks the retry write.
- A lease change blocks it, and stop() makes it a no-op.

## 6. External surfaces

One extra GitHub ref read after a failed one, at most one per pass. Two new audit events: main-head-read-retried and main-head-read-retry-skipped.

## 7. Multi-machine posture (Cross-Machine Coherence)

Per-machine reconciler, as before.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** open and closed PRs naming noteMainHead or the main head read, and the reconciler's failed-read test.
- **Found:** no earlier PR. mhk1 and mhk2 earlier today, both held by Ladder Operations before publication.
- **Differs:** a fresh read, written only under the guards of the joint table.

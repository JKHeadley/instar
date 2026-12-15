# Portable job recovery stops starting restores at the deadline

**Change class:** correction — corrects: observed: six successful restores at 2.1 simulated seconds each started the last restore at 10.5 seconds despite the shared ten-second budget — surface: portable job import rollback

## Decision

Check the monotonic clock before every restore, including the first attempt on each file. At or after the deadline, keep the last helper error if one exists and otherwise report that the deadline was reached. Use the same warning, journal and job block as any other incomplete recovery. Successful imports do no extra work.

## Over-block

When the machine is slow, a file that could have been restored later may stay changed. The job stays blocked for recovery. Starting late would keep synchronous work running on the server beyond the agreed budget.

## Under-block

A restore started before the deadline can finish after it. The limit governs when an attempt starts. Each helper still has its own timeout and the retry count stays at three. Changed files still get the same ownership and content checks.

## Interactions and rollback

The original pending journal entry and installation marker keep an incomplete job from running. The journal names up to five unrestored files. A failed journal update still leaves the original block in place. The receiving machine alone makes the decision. There is no change to transfer formats, settings, permissions or network calls. Reverting restores the earlier timing behavior without a data migration.

## Seen before

- **Searched:** JobPortableSync installation history, the portable restore tests and the prior restore review.
- **Found:** 2026-12-13, the restore retry change in #4699 introduced a shared deadline and checked it only in the error handler.
- **Differs:** A successful restore can consume the remaining time too. The new check runs before starting work on every file.

## Evidence

The regression case fails the final journal write after seven files are installed. It advances simulated time by two seconds per successful removal and checks the five start times, the exact remaining files, the warning, the journal, the marker and refusal of a second import.

## Second-pass review

**Reviewer:** Small Failures (non-author), 14 Dec 2026. CONCUR by static review. The deadline check covers first attempts on later files and retries. Skipped files are reported and the job remains withheld. The test checks five starts, two named files, the interrupted journal entry and the block on a new import.

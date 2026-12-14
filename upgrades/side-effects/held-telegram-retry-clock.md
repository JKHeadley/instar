# Side-Effects Review — Check both sides of the Telegram retry deadline

**Version / slug:** `held-telegram-retry-clock`

**Change class:** no-behaviour-change — only the test clock and its assertions change

## What changes

The two cases stay in one file. Each owns a clock shared with its storage workers. Startup and the original capacity refusal use real time. The test then controls Date.now in its isolated process and workers. It reads the original nextAttemptAt and leaves the stored record intact. The test still uses the real database, selection, recovery service and send path up to the fixture network.

## Decision-point inventory

- An unavailable account must hold the reply without sending. The retry timestamp must be a safe integer at least 30 seconds after the start of the send. The original upper bound remains.
- One millisecond before eligibility the database must return no admission. Recovery must process nothing, send nothing and leave history empty.
- At eligibility the database must return one admission. Only a pass with both counters zero can repeat. A processed failure stops the loop and fails the assertion.
- After success a second recovery must recover nothing. Both automation modes still require one network call, HTML emphasis and one original history entry.

## 1. Over-block

A skipped pass can still retry at 100 ms intervals. The ten-second polling budget uses monotonic time and the existing case timeout remains 60 seconds. Store requests and I/O timers remain real.

## 2. Under-block

The runtime also remembers held messages. Direct database reads on both sides of the boundary prevent that memory from hiding a broken selection query. The early check proves the observable refusal without claiming every internal branch ran.

## 3. Level-of-abstraction fit

Only the opted-in test bundle loads the clock wrapper before importing the real worker. Other tests use the existing worker entry and storage options. No production clock, retry rule, test selection or gate changes.

## 4. Signal vs authority compliance

The fixture supplies time only. The store and service still decide eligibility and delivery.

## 5. Interactions

The test gives its own worker and spool the same shared buffer. Cleanup closes the runtime and restores the Date.now spy and network stub. The next case starts with a new buffer.

## 6. External surfaces

No real Telegram endpoint is called. There is no new command, configuration or user action.

## 7. Multi-machine posture

Measure both versions on the same checkout with the same worker count and shared build. Compare summed file time and elapsed time separately. A focused result cannot establish full-lane savings.

## 8. Rollback cost

Revert this test and its three helper changes together. No data migration is involved.

## Seen before

Searched: adapter-authored-format | recoverHeld | nextAttemptAt | adapter-format-recovery-pass-retry (source, test and commit history)
Found: 2026-12-13, #4675 restricted recovery retries to passes with both counters zero. The earlier two-worker comparison overlapped the same waits without reducing summed work.
Differs: This change keeps the narrow retry, removes the long sleep and checks the exact eligibility boundary in the unsplit file.

## Self-action

unbounded-self-action: n/a. Only the existing bounded test poll repeats.

## Second-pass review

**Reviewer:** Increasing Throughput independently reviewed the four test paths on tree 70ba6e41d78a490c40c5899723dd3eb9fff5e2c5 over 4d39a70b on December 14, 2026 and concurred for matched screening. The review covered the real worker, database selection, early refusal, monotonic retry bound, duplicate prevention, formatting and history. This was a source review.

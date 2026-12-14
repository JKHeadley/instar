# Side-Effects Review — Check recovered Telegram history at the retry deadline

**Version / slug:** `recovered-telegram-history-clock`

**Change class:** no-behaviour-change — only the recovered history test clock and assertions change

## What changes

One recovery test uses the existing shared clock. Its real storage worker and runtime read the same time after the initial refusal. The two legacy import cases keep their normal worker.

## Decision-point inventory

- A capacity refusal leaves the network and history empty. The stored retry time must be a safe integer at least 30 seconds after the send began. The original 31-second upper check remains.
- One millisecond before that time, the database must select nothing. Recovery must leave both counters at zero and neither send nor log a reply.
- At the exact deadline the database must select one reply. Recovery must send the sealed HTML once and preserve the authored Markdown in history. The next pass must leave one send and one entry.

## 1. Over-block

The existing repeated recovery passes still use a real 250 ms delay, a 15-second limit and a 90-second outer timeout. A monotonic deadline keeps the loop bounded while the retry clock is frozen. Warnings and schedule diagnostics remain.

## 2. Under-block

The test reads the real worker separately to ensure that an in-memory hold cannot mask a selection error. It leaves the stored deadline intact.

## 3. Level-of-abstraction fit

The existing fixture controls time only. The runtime, database and formatting code remain unchanged.

## 4. Signal vs authority compliance

The clock supplies a timestamp. Only the normal recovery path can authorize and record the send.

## 5. Interactions

The recovery case owns its buffer. Cleanup closes the adapter and runtime and restores the date spy and network stub. Both import cases retain their original setup.

## 6. External surfaces

The fixture intercepts Telegram requests. There are no new commands, settings or external calls.

## 7. Multi-machine posture

On December 14, both Laptop runs used two workers and the same lockfile. The two runs used different temporary checkouts. All three cases passed in both runs. The file took 34.160 seconds on 30189f84 and 4.171 seconds on 8463638d. The recovery case took 31.410 and 1.461 seconds respectively. These measurements cover one test file and do not establish a saving for the full suite.

## 8. Rollback cost

Revert the one test file and its records. The existing shared helper remains available to the other test.

## Seen before

Searched: recovered-history-format | recoverUntilSent | nextAttemptAt | held-telegram-retry-clock (source and commit history)
Found: 2026-11-25, #3704 covered recovered formatting. On 2026-11-29, #4150 introduced the bounded recovery loop. On 2026-12-14, #4702 added the shared retry clock.
Differs: This case recovers a session reply through the send policy and checks original history. It keeps the earlier diagnostic loop and moves its deadline to monotonic time.

## Self-action

unbounded-self-action: n/a. Only the existing bounded test loop repeats.

## Second-pass review

**Reviewer:** Increasing Throughput independently reviewed tree 98a9f2cb985d74ee37a47e43ff25f04b3207162b over 30189f8475 on December 14, 2026 and concurred for matched screening in 262d2cd5. The source review covered the shared clock, early refusal, eligibility, one formatted send, original history, the monotonic poll limit and both legacy cases.

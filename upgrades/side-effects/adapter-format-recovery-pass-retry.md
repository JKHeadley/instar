# Side-Effects Review — The adapter format test repeats its recovery pass until the held reply is sent

**Version / slug:** `adapter-format-recovery-pass-retry`

**Change class:** no-behaviour-change — test only: tests/unit/telegram-origin/adapter-authored-format.test.ts repeats the held-reply recovery pass, only while a pass skipped the reply untouched, instead of requiring the first pass to send; no shipped file changes

## What changes

The test holds one reply on a capacity refusal, waits until its recorded next attempt is due, then called `recoverHeld()` once and required `recovered: 1`. A pass can skip a due reply without failing: `reserveRecoveryAttempt` answers "not reserved" when another writer holds the store's write lock past its 25 ms busy timeout, and `recoverHeld` returns at once if a pass is already running. Both leave the reply eligible for the next pass, which is the designed production behaviour. On a loaded machine the single pass then returned `processed: 0, recovered: 0`, the exact recorded failure (M5 run for #4669 on 13 Dec, and 1 Dec and 9 Dec).

Now the test repeats the pass every 100 ms only while a pass skipped the reply without touching it (`processed: 0, recovered: 0`), polling for about 10 s (a polling budget, not a hard deadline for a pass already awaited), then asserts `recovered: 1` on the last pass. A pass that processed the reply but did not send it still fails at once. Every later assertion is unchanged, including that the network was called exactly once and that the wire text keeps its HTML formatting.

## Decision-point inventory
- Recovery pass sends: unchanged, asserted.
- Recovery pass skips without touching the reply (lock busy or pass running): the test now tries again instead of failing.
- Recovery pass processes the reply but does not send it: still fails, unchanged.
- Network called more than once: still fails (`toHaveBeenCalledOnce`).

## 1. Over-block
None: no shipped code changes.

## 2. Under-block

A real defect where recovery never sends still fails after 10 s. A defect that sends twice still fails on the exactly-once assertion. The test no longer catches "the first pass after the due time does not send", which production does not promise.

## 3. Level-of-abstraction fit
The retry sits in the test, matching how the production scheduler treats a skipped pass.

## 4. Signal vs authority compliance
No signal or authority changes.

## 5. Interactions
None outside this test file.

## 6. External surfaces
None.

## 7. Multi-machine posture
None; test only.

## 8. Rollback cost
Revert one test file.

## Cause evidence

Read in source on main 355586dd: OriginStoreBackend.reserveRecoveryAttempt (busy answers false; comment names the 25 ms busy timeout) and TelegramOriginRuntime.recoverHeld (returns zero when a pass is running; the bot path continues past a refused reservation before counting it processed). Ruled out: the 2-second lease-lapse retry episode, because the test's refusal cause (account-unknown) is not in ORIGIN_CAPACITY_CLEARS_SOON. Not yet proven by a reproduction; the fix is safe either way, because it only retries what production retries.

## Seen before

Searched: adapter-authored-format | recoverHeld retry | flaky-history (local verify records and flaky history, 2026-12-13)
Found: the same test retried on 1 Dec, 9 Dec (#4458) and 13 Dec (#4669, which cost a 40-minute Studio main check through declined equal-tree credit)
Differs: first fix aimed at the pass's single-shot assumption.


## Second-pass review

**Reviewer:** Increasing Throughput, an independent session that wrote none of this change, 13 Dec 2026 08:21 PT: CONCUR for screening on tree c79a60d8 over 355586dd (source review, no reproduction): the cited lines permit a pass to skip before counting processed; both modes keep the due-time check, no early send, exactly one network call, the HTML and history assertions; thrown errors propagate. Its follow-up point, that the retry should be limited to the observed skip (processed 0 as well as recovered 0), is applied in this tree, and the same reviewer re-read the exact revised tree 2c504cea at 08:22 PT and concurred: only a zero-processed, zero-recovered pass is retried, a processed reply with zero recovered fails at once, and the single-send, HTML and history checks are intact.

# Side-Effects Review — Re-offer a Green the Merger Was Not Ready For

**Version / slug:** merge-handoff-not-ready-reoffer
**Date:** 2026-12-19
**Author:** Echo, Small Failures (Chief of Staff 65fcb64e)
**Second-pass reviewer:** to be named after the non-author review
**Change class:** capability — ladder: not applicable: no config flag, Local Verify re-offers a green after 45 seconds when the merger answered that it was not ready, instead of leaving it to the merger's 10-minute tick
**Tier:** 1 (Chief of Staff 65fcb64e): a retry-timing change. Merge authority, the merger's gates and the checks are unchanged.

## Summary of the change

This record is the design note.

When Local Verify hands a green PR to the merger, the merger can answer that it was not ready to judge it:
- `warm-up`: no gather has finished since it started;
- `skipped:busy-in-act`: it was acting on another PR;
- `handoff-not-eligible:hold-release-debounce`: a hold had just cleared and its release debounce had not passed;
- `handoff-not-eligible:held`: a hold was in force at the hand-off. Holds are often released seconds after a pass: on 19 Dec #4807 was held at 11:44:37 PT and released at 11:44:43 (Chief of Staff 527d9581).

Before, Local Verify treated these like any other refusal and dropped the green. It then waited for the merger's own 10-minute tick to find it. Meanwhile the next verify started on a main that the green's later landing then moved. On 19 Dec there were four such results: 11:11Z (#4778), 18:00Z (#4794), 19:21Z (#4805), and one unmeasurable refusal at 18:23Z (#4797).

After this change:
- src/localVerify/handoffReadRetry.ts adds `MERGER_NOT_READY_OUTCOMES` (exactly those four outcomes), `MERGER_NOT_READY_REOFFER_MS` ([45,000, 240,000, 360,000]), `mergerNotReadyReofferDelay()` and `isMergerNotReady()`.
- In LocalVerifyService's hand-off `finish()`, a not-ready answer keeps the green and re-offers the same PR/head after a back-off of 45 s, then 4 min, then 6 min, chosen by how many re-offers that PR/head has already spent (`mergerNotReadyReofferDelay`). The first catches a warm-up or a busy merger. The last lands 10 min 45 s after the first answer, just past the merger's release debounce of 600 s since it first saw the hold, so a hold released seconds after a pass merges then instead of at the next 10-minute tick. Each re-offer reaches the merger, which reads the live hold again, so a hold still in force is refused again. Each re-offer spends one slot of the existing per-head budget (`HANDOFF_READ_RETRY.budgetPerHead`, 3, shared with the read retries). When the budget is spent, a `merge-handoff-retry-exhausted` line is written and the green is left to the merger's tick, as before.
- The timer body is now one private method, `scheduleTimedReoffer`. The existing 30 s contexts-unverifiable re-offer uses it unchanged, with the same reason, delay, audit lines and budget.
- Dispatch is never held. `finish()` still calls `reofferStranded()` and `pump()` straight away.
- `refused:verify-record-unmeasurable` stays a refusal and is not re-offered.
- Tests: tests/unit/localVerify/strandedGreenReoffer.test.ts gains four cases (six with it.each) by Echo and two regression cases by Ladder Operations. A further case covers a hold refused twice, then the debounce, then the merge. Their cases cover a re-offer whose timer fires while main is red and that is re-offered once main recovers, and a spent budget that stays spent through a later green main. Their fixture change grants one ancestor pair (sha 9 to sha b) for the whole file.

## Decision-point inventory

- Which hand-off outcomes are re-offered after a timer — **invariant**; basis: enumerable-domain; evidence: the merger's not-ready answers are a closed set of four reason strings, and every other outcome keeps its existing path.
- The back-off of 45 s, 4 min, 6 min and the budget of 3 — **invariant**; basis: external-constraint; evidence: the Chief of Staff set 3 tries starting at 30 to 60 s (65fcb64e) and added held (527d9581). The last re-offer must land after the merger's 600 s release debounce (greenPrLogic debounceHoldRelease, tickIntervalMs 600,000), which 45 s spacing cannot reach. The budget is the existing shared per-head budget.

## 1. Over-block

None. Nothing new is refused or held.

## 2. Under-block

None. A re-offer goes through the normal hand-off: `reofferStranded` skips a superseded record, `offerMerge` proves the base again, and the merger applies every gate again. A debounce that has not passed answers the same again (the merger's release needs two clear gathers and its tick interval since the hold was first seen), so the re-offers can end exhausted and the green falls back to the tick.

## 3. Level-of-abstraction fit

This is the same place and mechanism as the existing 30 s re-offer.

## 4. Signal vs authority compliance

No authority change. Local Verify only offers. The merger decides.

## 5. Interactions

- Shares the per-head budget with the read retries, so one head can get at most 3 re-offers across all causes.
- When the timer fires with main unhealthy, the green waits for a green main, exactly as the 30 s path does.
- A re-offer while another hand-off is in flight waits in `strandedRetry` for the next `reofferStranded()` call.
- If the merger's tick merges the PR first, the re-offer meets a closed PR and ends as before.
- tests/unit/localVerify/handoffReadRetry.test.ts listed `handoff-not-eligible:held` among the real answers that are never kept (from #4661). That row pinned the behaviour this change replaces, and it failed hro1c's focused screen (Turns 73709e28). The row is moved to its own case in that file. The case checks that a held answer is re-offered after 45 s on this schedule, is not kept for the read retry, and starts no new test run. The other five real-answer rows are unchanged.

## 6. External surfaces

There are more merger hand-off calls: at most 3 per head, at 45 s, 4 min and 6 min. No GitHub write is added by Local Verify; the merger's own calls are unchanged per call.

## 7. Multi-machine posture (Cross-Machine Coherence)

Runs only on the lease holder that ran the hand-off. The timer is in-process and is lost on restart, which leaves the green to the merger's tick as before.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** hand-off retries in handoffReadRetry.ts and LocalVerifyService.ts.
- **Found:** the 30 s contexts-unverifiable re-offer and the status-reconciliation read retries.
- **Differs:** this adds the merger's not-ready answers to the timed re-offer and reuses its code.

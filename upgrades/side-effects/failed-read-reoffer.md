# Side-Effects Review — a pass refused on a failed read is offered again

**Version / slug:** `failed-read-reoffer`
**Date:** 2026-12-21
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: #4925 passed its full run on 2026-12-21 and then waited 9 minutes 32 seconds to land because the merge step could not read its verify record, and nothing offered it again — surface: a merge refused only because a read failed is offered again within the existing three re-offers, and the first four failed reads on a head no longer count as merge attempts
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: about fifty lines over five source files, no new timer, file or setting, undone by a revert.

safe-merge answers `refused:verify-record-unmeasurable` when it could not check the verify record. Some of its reasons mean only that a read failed: the server did not answer, the pull request could not be re-read, or the record could not be read. The hand-off treated them all as a definite refusal, so a passing change waited for the watcher's ordinary pass.

1. `src/monitoring/MergeRunner.ts`: `parseResultDetail` keeps its fixed failed-read category for this outcome only when EVERY reason is one of those three. Any other, mixed, malformed or missing reason keeps none. Each reason is classified on its own, and one definite answer (a 403) wins in any order.
2. `src/localVerify/handoffReadRetry.ts` and one line in `src/localVerify/LocalVerifyService.ts`: the outcome joins the retryable reads, and only with a transient category, exactly as the two other merge-script reads do. The per-head budget of three is unchanged and shared.
3. `src/monitoring/greenPrLogic.ts` and `src/monitoring/GreenPrAutoMerger.ts`: a failed read no longer advances the watcher's attempt ladder for the first four on a head. Without this the 30-second backoff could refuse the re-offer itself, and three failed reads would give the pull request up until it got a new head. Both follow from the code; neither has been seen in the log.

**Observed:** #4925 (21 Dec) passed at 23:06:18 UTC, was refused at 23:07:19 with `record-read-failed`, and landed at 23:15:51 on the same pass. #4797 (19 Dec, `server-unreachable`) and #4874 (21 Dec UTC, `pr-reread-failed`) landed 31 and 69 seconds after the same refusal, on an ordinary watcher pass that happened to be close. The outcome appears six times in the retained log since 6 Dec; the first three carry no reason.

## Decision-point inventory

- **Is this refusal a failed read?** — invariant: a closed list of three fixed reason codes, and every reason must be on it; anything unknown is a definite refusal.
- **Does it count as an attempt?** — invariant: the first four per head do not, which is one offer plus the three re-offers; a test pins that equality.

## 1. Over-block

Reduced. Nothing new is refused.

## 2. Under-block

None. A re-offer goes back through the whole hand-off and every gate of the watcher and safe-merge. No failed read is ever read as a pass. A definite answer (403, 404) keeps today's path.

## 3. Level-of-abstraction fit

Uses the existing reason codes, the existing detail category, the existing retry store and the existing ladder. The rule about attempts sits in the ladder's own function.

## 4. Signal vs authority compliance

No authority added. The category decides only whether to ask again.

## 5. Interactions

- **Other failed reads:** the ladder rule covers every outcome that carries a transient category, so `refused:contexts-unverifiable` and `error:pr-unreadable` gain it too. #4863 shows that retry working: refused on a failed checks read on 20 Dec, offered again 90 seconds later, landed.
- **Order of the queue:** each failed read on the oldest pull request ends the watcher pass it happened in, the fifth included. From the fifth on, a later pass that falls inside the backoff gives the turn to the next pull request, as today.
- **Main red, rate limit, change class:** their own branches run first and are unchanged.
- **Stored episodes:** one optional field, `failedReads`. An older version ignores it.
- **Self-action model:** the hand-off's worst case per head is unchanged, since the budget is shared.

## 6. External surfaces

None new. `merge-handoff-result` now also carries the failed-read category for this outcome.

## 7. Multi-machine posture (Cross-Machine Coherence)

machine-local BY DESIGN: the retry store and the episode belong to the machine that holds the landing lease, as before. It is a verifier change, so it takes the coordinated install on the Studio and the M5.

## Self-action

unbounded-self-action: none added; at most three re-offers per pull request and head, shared with every other failed read.

## 8. Rollback cost

Revert the commit; a verifier install brings it back.

## Seen before

- **Searched:** the merge watcher's log and the verify log since 6 Dec, and the retry list's own history
- **Found:** #4661, #4707 and the 14 Dec opening-read case added the other failed reads to the same list
- **Differs:** this outcome was left out on purpose because it also covers real refusals; its reasons now tell the two apart

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-21; the answer is recorded in the pull request's description.

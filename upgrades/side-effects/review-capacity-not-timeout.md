# Side-Effects Review — a cross-model review on a busy machine waits for a model slot and names a full slot cap

**Version / slug:** `review-capacity-not-timeout`
**Date:** 2026-12-21
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: the spec-converge cross-model review reported "degraded: timeout" after about 6 seconds, twice, even with --timeout-ms 600000, while a direct codex exec worked — surface: a review waits for a host model slot up to its review budget, and a refused slot is classed capacity-unavailable, not timeout
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: about sixty lines in four source files and the review script, undone by a revert.

The review script builds its reviewer through the ordinary intelligence factory, which wraps every model call in the host-wide spawn cap (8 slots shared by everything on the machine). A background call waits at most 5 seconds for a slot (`INSTAR_SPAWN_ACQUIRE_MS`, default 5000). On a busy machine the review never got a slot, the cap threw `LlmCapacityUnavailableError` ("LLM spawn capacity unavailable (acquire-timeout) after 5003ms"), and `classifyReviewFailure` matched the word "timeout" in that text. The result read as a reviewer that ignored `--timeout-ms`.

1. The reviewer passes a slot wait to the intelligence factory as `spawnCapFallbackAcquireMs`, for the codex, gemini and claude reviewer families: the operator's configured `intelligence.spawnCap.acquireMs` when the review config carries it, else its resolved review budget (the explicit `--timeout-ms`, else the family's configured value, else 120 s); `reviewSlotWaitMs` decides. The standalone script's config loader now carries `intelligence.spawnCap.acquireMs`, which only the server applied before. The factory hands the value to the spawn-cap wrapper as `fallbackAcquireMs`, which uses it only when `INSTAR_SPAWN_ACQUIRE_MS` and the boot-injected config are both unset (`isSpawnAcquireExplicit()`); an explicit `acquireMs` dependency still wins. Every other caller passes nothing and keeps the 5000 ms window. No environment is changed.
2. `src/core/crossModelReviewer.ts`: `classifyReviewFailure` returns `capacity-unavailable` for the typed capacity error (its `capacityUnavailable` marker), and for its message when re-thrown as text, before the timeout word match.

**Observed:** reported twice (Maturation build CMT-5089, 2026-12-18; GPAM fleet, 2026-12-20); cause found by Queue Pace on 2026-12-20 in the code above.

## Decision-point inventory

- **Failure class of a refused review** — invariant: a typed error and its fixed message map to one class; nothing is weighed.
- **Slot wait for a review** — judgment-candidate within an existing floor: the cap itself (8 slots, waiters ceiling) is unchanged and still arbitrates; only how long a review waits changes, bounded by the review's own resolved budget (30 s to 900 s by the existing clamp, or the explicit caller value). An operator setting always wins.

## 1. Over-block

None added. A review that would have been refused after 5 seconds now waits for a slot.

## 2. Under-block

The cap still holds: the review takes a slot like any other call and never runs above the limit. A review that waits its whole limit without a slot still fails, now named correctly.

## 3. Level-of-abstraction fit

The wait is set where the review budget is resolved, per provider, through the factory's existing options; the shared cap and its default are untouched and no process environment is changed.

## 4. Signal vs authority compliance

No new authority. The class is a label in the review result.

## 5. Interactions

- **Spawn cap:** a waiting review holds one waiter place (ceiling 64) while it polls, as any caller does.
- **Aggregation:** `capacity-unavailable` is a degraded reason like `timeout`; `aggregateRoundOutcomes` treats every degraded reason alike, so round and spec flags are unchanged in kind.
- **Operator setting:** precedence is `INSTAR_SPAWN_ACQUIRE_MS`, then the configured `intelligence.spawnCap.acquireMs`, then the review budget. The server injects the configured value at boot; a standalone script run never did, so the script's config loader now carries it and the reviewer passes it (`reviewSlotWaitMs`) instead of the budget.
- **Total time:** the slot wait and the review are separate windows, so a review can take up to its slot wait plus its review budget. With no operator setting that is twice the budget: at most 30 minutes for a configured family value (the existing 30 s to 900 s clamp), but an explicit caller budget (`--timeout-ms`) is not clamped, so it sets both windows. An operator slot wait replaces the first window. Chosen over splitting one budget because a review that waited for a slot should still get its whole review time.
- **Server callers:** a review run inside the server waits the same way; no other server caller passes a fallback.
- **Module surface:** `src/core/hostSpawnSemaphore.ts` gains one public export, `isSpawnAcquireExplicit`, read by `SpawnCapIntelligenceProvider`; the semaphore test that pins the module's export list adds it.

## 6. External surfaces

The degraded reason text: `capacity-unavailable` where `timeout` was shown for this case.

## 7. Multi-machine posture (Cross-Machine Coherence)

machine-local BY DESIGN: the spawn cap counts model processes on one machine, and a review waits on the machine that runs it.

## Self-action

unbounded-self-action: none; the slot wait is one bounded poll loop that already exists, now with a deadline equal to the review budget.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the CMT-5202 cases, the Queue Pace note of 2026-12-20 and the spawn-cap code
- **Found:** `llmErrorClass.ts` already classes this message as `capacity` for other callers
- **Differs:** the review classifier had its own word match and never checked for it

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-21; the answer is recorded in the pull request's description.

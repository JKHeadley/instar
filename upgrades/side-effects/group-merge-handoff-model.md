# Side-Effects Review — the merge hand-off model counts every re-offer path

**Version / slug:** `group-merge-handoff-model`
**Date:** 2026-12-21
**Author:** Echo, Small Failures
**Change class:** no-behaviour-change — corrects only the self-action model of the merge hand-off in src/testing/selfActionRegistry.ts; no runtime code changes
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: one model in one test-side registry file, undone by a revert.

The self-action registry's model of the merge hand-off (`local-verify-merge-handoff`) said a refused record "is never re-offered" and allowed one watcher call per PR. That has been wrong since read retries and merger-not-ready re-offers landed, and since #4921 added one re-offer after a moved base. The model now composes the real limits, using the real `HANDOFF_READ_RETRY.budgetPerHead`, `isRetryableHandoffReadFailure` and `isMergerNotReady` from `src/localVerify/handoffReadRetry.ts`:

1. A generic refusal, or an uncertain action (the hold expired unanswered), ends the chain after one call.
2. Read failures and a merger that was not ready share one per-head budget of re-offers.
3. A moved base gets one re-offer per PR and head. A second moved base, or one on a retained offer, asks for a fresh run, which is a new verification, not a watcher call.

Worst case for one chain of one PR and head in one process, while the budget and the moved-base marker are kept: 1 + budgetPerHead + 1 = 5 calls; across the three modelled PRs, 7. The first modelled refusal takes the timed re-offer only with a qualifying transient detail and a current-base proof, which the model assumes. `boundK` and `perTargetBoundK` are derived from the budget, so a budget change moves the bound with it.

Not changed: `LocalVerifyService.ts`, `handoffReadRetry.ts`, and any runtime behaviour.

## Decision-point inventory

None added or changed. The model reproduces existing decisions; it decides nothing at runtime.

## 1. Over-block

None. The convergence test now allows up to 7 calls where it allowed 3, which matches what the service already does.

## 2. Under-block

None at runtime. In the test, a regression that added an unbudgeted re-offer would now push the count past 7 and fail, where the old model could not see re-offers at all.

## 3. Level-of-abstraction fit

The model imports the budget and the two outcome predicates instead of copying them, so the model and the service cannot drift apart on those. The branch order is described from `finish()` in `LocalVerifyService.ts`.

## 4. Signal vs authority compliance

No authority added; this is a test model.

## 5. Interactions

- **Import:** `selfActionRegistry.ts` imports `handoffReadRetry.ts`, which itself imports nothing, so no import cycle is added.
- **Proof:** the direct service tests in `tests/unit/localVerify/handoffReadRetry.test.ts` prove the limits; the model only composes them, and the comment says so.
- **Restart:** a restart clears the budget and the marker. A green stranded on our own posted status is restored from disk and gets one restored offer through the ordinary `offerMerge`; that offer starts a new chain, which can lead to up to 5 calls like any chain. The restart text in the model says this.
- **Status refusals:** a `status-*` refusal is our own posted-status check and returns before the watcher is called, so it is described, not counted as a watcher call.
- **Module surface:** no export added or removed.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not applicable: a test-side model with no state.

## Self-action

unbounded-self-action: none; the model's own count is the bound under test (7 total, 5 per chain in one process).

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the registry's other local-verify controllers and the hand-off code in `LocalVerifyService.ts` (`offerMerge`, `startMergeHandoff`, `finish`, `armHandoffReadRetry`, `scheduleTimedReoffer`, `reofferStranded`)
- **Found:** the budget and the moved-base marker are keyed by PR and head; the budget is spent when a retry is armed and never reset in a process
- **Differs:** the old model described the hand-off before those re-offers existed

## Second-pass review

**Reviewer:** Ladder Operations (non-author), who set this scope on 2026-12-21. Their verdict is recorded in the pull request's description.

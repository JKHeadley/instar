# Side-Effects Review — Local Verify conflict precheck

**Version / slug:** `local-verify-conflict-precheck`
**Date:** `2026-12-10`
**Author:** `echo-increasing-throughput`
**Second-pass reviewer:** `conflict_queue_mapper`
**Tier and effort:** `Tier 1, a small reversible queue correction; one independent harm-only review round.`
**Change class:** correction — corrects: PRs that already conflict with current main can occupy a verifier slot before failing — surface: confirmed conflicts leave the Local Verify line and are reported to the configured operator.

## Summary of the change

The PR admission path now uses GitHub's exact `CONFLICTING` result when its base is the current `main`. The main-head observer checks queued and waiting PRs after `main` moves. Confirmed conflicts leave the runnable line and generate one notice per PR head through the existing operator notifier. Unknown or unreadable mergeability does not create a new conflict refusal. The existing `PrView` seam carries the mergeability value; no new external service or persisted state is added.

## Decision-point inventory

- `LocalVerifyService.request` — modify — refuse admission only for a confirmed conflict against the exact current main head.
- `LocalVerifyService.noteMainHead` — modify — recheck queued and waiting PRs when the observed main head changes.
- Existing operator notice path — pass-through — report the PR number, head, and conflicting main head.

## 1. Over-block

A temporary GitHub `UNKNOWN` response or a failed PR-view read does not create a new conflict hold. A previously known conflict stays held until a fresh read proves it mergeable against the current main head; this can delay a PR while GitHub is unable to provide that proof.

## 2. Under-block

The check cannot prevent a conflict arising after the PR's final read and after its run has started. The run still verifies the recorded base, and the next main-head observation checks queued work again. A transient unknown result is allowed through by design.

## 3. Level-of-abstraction fit

This is a deterministic queue decision based on GitHub's explicit mergeability field, implemented in the existing Local Verify admission and main-head paths. Notification uses the configured operator notifier; no separate delivery mechanism was added.

## 4. Signal vs authority compliance

The queue decision is a narrow authority: a confirmed GitHub `CONFLICTING` result for the exact current base is not runnable work. Unknown or unreadable results do not block. The operator notice is a signal through the existing configured channel.

## 4b. Judgment-point check (Judgment Within Floors standard)

No competing-signals heuristic was added. Whether a PR conflicts with an exact base is an enumerable GitHub result; the code does not infer conflict from file overlap or stale ancestry.

## 5. Interactions

- **Shadowing:** the check runs at PR admission and during a main-head recheck; normal verifier dispatch remains the existing execution path.
- **Double-fire:** a PR head is notified once even if it is refused repeatedly or found again on later passes.
- **Races:** PR checks are fenced while the current main-head recheck is in progress. A stale or unknown result does not create a new conflict hold.
- **Feedback loops:** resolving a conflict causes a fresh request only after GitHub reports `MERGEABLE` for the current base.

## 6. External surfaces

The existing operator notice includes the PR number, PR head, and main head. No message is sent to a PR author and no GitHub comment is created. The queue snapshot excludes conflicted entries, and the request returns `merge-conflict` for a definite admission refusal.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No dashboard, approval, or secret-drop surface is changed.

## 6c. Delight the user (Delight the User standard)

No screen a person sees is changed.

## 7. Multi-machine posture (Cross-Machine Coherence)

Each verifier uses its existing GitHub PR-view seam and local queue. No queue or conflict state is replicated between machines.

## 8. Rollback cost

Revert this change. Any PR already removed from the queue can be admitted again through the existing request path. No migration or durable state cleanup is required.

## Conclusion

No named real harm was found in the reviewed implementation. On the rebased tree, the focused service suite passed 248/248 and `tsc --noEmit` passed; Turns is screening the source on the Mini.

## Second-pass review

**Reviewer:** `conflict_queue_mapper` (non-author, independent review). CONCUR: the change blocks only definite conflicts against the exact current main base, notifies once per PR/head through the existing operator channel, and leaves unknown mergeability eligible. No named real harm found. The source diff is unchanged from the reviewed implementation; the new base applies cleanly.

## Evidence pointers

- Source: `src/localVerify/LocalVerifyService.ts`, `src/localVerify/serviceSeams.ts`, `src/localVerify/waitingList.ts`.
- Tests: `tests/unit/localVerify/LocalVerifyService.test.ts`.
- Review: `conflict_queue_mapper`, one harm-only round.

## Class-Closure Declaration (display-only mirror)

Change class: correction — corrects: PRs that already conflict with current main can occupy a verifier slot before failing — surface: confirmed conflicts leave the Local Verify line and are reported to the configured operator.

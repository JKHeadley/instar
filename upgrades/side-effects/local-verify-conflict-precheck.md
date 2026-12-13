# Side-Effects Review — Local Verify conflict precheck

**Version / slug:** `local-verify-conflict-precheck`
**Date:** `2026-12-10`
**Author:** `echo-increasing-throughput`
**Second-pass reviewer:** `conflict_queue_mapper`
**Tier and effort:** `Tier 1, a small reversible queue correction; one independent harm-only review round.`
**Change class:** correction — corrects: PRs that already conflict with current main can occupy a verifier slot before failing — surface: confirmed conflicts leave the Local Verify line and are reported to the configured operator.

## Summary of the change

The PR admission path now uses GitHub's exact `CONFLICTING` result when its base is the current `main`. When `main` moves, the main-head observer checks the bounded runnable queue before allowing another PR start. It checks and notifies waiting PRs in the background without holding starts, and `request()` checks mergeability again when a waiter is admitted. Confirmed conflicts leave the runnable line and generate one notice per PR head through the existing operator notifier. Unknown or unreadable mergeability does not create a new conflict refusal. The existing `PrView` seam carries the mergeability value; no new external service or persisted state is added.

## Decision-point inventory

- `LocalVerifyService.request` — modify — refuse admission only for a confirmed conflict against the exact current main head.
- `LocalVerifyService.noteMainHead` — modify — recheck queued PRs before another PR starts and check waiting PRs without holding starts when the observed main head changes.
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
- **Races:** only the bounded runnable queue is fenced while the current main-head recheck is in progress. The waiting-list scan is non-blocking; each waiter is rechecked at admission. A stale or unknown result does not create a new conflict hold.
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

The original implementation could hold every PR start while serially checking up to 200 waiting PRs. This update removes the waiting list from the dispatch barrier. Small Failures reviewed source tree `613d316b35f66b16e08409629853a18292254b01` and found no named harm across machine availability, data loss, exposure, misdirected notices, or money spent. The Local Verify service test file passed 250/250; repository invariants and TypeScript checks passed.

## Second-pass review

**Reviewer:** `echo-small-failures-big-delays` (non-author, independent review at source tree `613d316b35f66b16e08409629853a18292254b01`). CONCUR: the start barrier covers only the bounded runnable queue; waiting PR checks run without holding starts and admission checks mergeability again. The reviewer found no named harm across the five checks. They noted an existing rerun comment was above the wrong method; that comment has been moved above `rerunFailures`.

**Reviewer:** `conflict_queue_mapper` (non-author, G-V union review at code tree `12610eb5e5cd3fb6aff6b942a46e1989ae613af7`). CONCUR across the combined conflict precheck, unit-lane timeout, and red-main rerun changes. The reviewer checked the seven flagged paths and found no named machine, data, exposure, messaging, or money harm. The confirmed-conflict check remains tied to the current main head; known-other ancestry remains skipped; the unit lane stays within the 120-minute overall cap.

**Reviewer:** `conflict_queue_mapper` (non-author, G-V union review at code tree `12610eb5e5cd3fb6aff6b942a46e1989ae613af7`). CONCUR across the combined conflict precheck, unit-lane timeout, and red-main rerun changes. The reviewer checked the seven flagged paths and found no named machine, data, exposure, messaging, or money harm. The confirmed-conflict check remains tied to the current main head; known-other ancestry remains skipped; the unit lane stays within the 120-minute overall cap.

## Evidence pointers

- Source: `src/localVerify/LocalVerifyService.ts`, `src/localVerify/serviceSeams.ts`, `src/localVerify/waitingList.ts`.
- Tests: `tests/unit/localVerify/LocalVerifyService.test.ts`.
- Review: `echo-small-failures-big-delays`, one harm-only round at source tree `613d316b35f66b16e08409629853a18292254b01`.

## Class-Closure Declaration (display-only mirror)

Change class: correction — corrects: PRs that already conflict with current main can occupy a verifier slot before failing — surface: confirmed conflicts leave the Local Verify line and are reported to the configured operator.

# Side-Effects Review — Recovering a green handoff after a temporary read failure

**Version / slug:** `merge-handoff-retry`
**Date:** `2026-12-10`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: green verification records can be stranded by temporary merge reads or a moved main base — surface: a green change is retried through the existing checks or re-verified against current main`

Tier 1, reversible code change. No spec-convergence round; effort so far is one isolated build pass. Tests are authored but not run because the coordinator owns the test slots.

## Summary of the change

This Tier 1 repair addresses two measured stalls in the merge handoff. A refusal because GitHub's required check contexts could not be read gets one retry after 30 seconds for the same pull request and head. A green verification based on an older observed main head is sent back through the existing request path for a fresh verification against the currently read base. The merge watcher still decides whether a merge may happen, and its lease, pause latch, breaker, ownership, hold, review and safe-merge checks remain in force. The watcher result carries only a fixed scrubbed error category into the verifier audit; raw response text is discarded.

## Decision-point inventory

- `LocalVerifyService.offerMerge` — modify — retry one specific transient read refusal and route a known stale base to a fresh verification.
- `DefaultMergeRunner` result parsing — modify — convert untrusted read error text into a small fixed category before it leaves the process.
- `GreenPrAutoMerger` handoff result — pass through — carry the safe category to the verifier audit; no new merge authority.

## 1. Over-block

The retry classifier is limited to the explicit `refused:contexts-unverifiable` outcome. A permanent red check, missing review, hold, ineligible author, changed head, disabled merge line or any other refusal is not retried by this addition. If the read remains unavailable, there is only one retry for that PR and head; it then waits for the existing normal watcher path.

## 2. Under-block

The automatic retry does not cover other safe-merge failures, including a temporary failure reported under a different outcome. Those remain visible as refusals and can be acted on through the existing watcher or operator workflow. A stale main that has not yet reached this server's observed main head cannot be identified here; safe-merge still performs its current act-time checks, and the next main observation refreshes the base used by a subsequent request.

## 3. Level-of-abstraction fit

The verifier owns whether its green record still represents the current main base, so it uses its existing fresh-request path when the base is known to have moved. The merge watcher remains the authority for acting. The retry re-enters that watcher with the same exact verified head, which re-reads GitHub and repeats the existing eligibility and safety gates.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change produces a signal consumed by an existing smart gate.

The fixed error category is diagnostic only. It does not authorize a merge. A retry calls the same watcher, and only its unchanged gates and safe-merge can act. A stale base never reaches the watcher as an old green answer; it becomes an ordinary fresh verification request.

## 4b. Judgment-point check

The new classifier is an enumerable structural invariant: only the exact `contexts-unverifiable` result can receive one retry. It does not decide whether a pull request is eligible to merge.

## 5. Interactions

- The retry is delayed 30 seconds and capped at one attempt per exact pull-request number and head in the service process. A repeated context read failure is recorded as exhausted and is not rescheduled.
- The retry goes through `MergeHandoff`, which is wired to the existing watcher. It does not call safe-merge directly or skip its single-flight, lease, breaker, pause, owner, hold, review or final checks.
- A newer record for the pull request still supersedes the stranded one. If main moved, a fresh request reads the current PR and base; the old record is never reoffered.
- If a server restarts before the delayed retry fires, the in-memory timer is lost. This leaves the refusal in the audit and does not create persisted retry state or replay after restart.

## 6. External surfaces

The local verifier audit gains a fixed `detail` category such as `http-status:503`, `network:ECONNRESET`, or `unclassified-read-error`, and transition events for a scheduled, ready, exhausted, or stale-base re-verification. It never persists free-form command output, a URL, a token or an authentication string. GitHub may receive one additional read/merge attempt for a specific already-green head after a transient context-read refusal; no other external operation is added.

## 7. Multi-machine posture

Machine-local by design: the retry timer and once-per-head cap live in the active verifier service that owns the merge handoff. Only that service calls the lease-aware watcher, which remains the pool's single merge actor. No user-facing notice, durable retry state, URL or status endpoint is added.

## 8. Rollback cost

Revert the code and documentation, then ship the normal patch update. The retry cap and timer are in memory; no data migration or agent state repair is needed. Existing merge gates remain unchanged throughout rollback.

## Conclusion

The change adds one bounded retry for a specific unreadable-check result and redirects known stale-base greens into fresh verification. It does not broaden merge eligibility or introduce a new path to merge. It is ready for independent review and the coordinator's focused screen; tests have been written but not run by this author.

## Second-pass review

**Reviewer:** /root/review_merge_retry_final (non-author) CONCUR at b8a5ede1ed8e8e41741e350f60f78b83d0b8a723

The reviewer read all nine changed paths. No blocker was found in the one-retry cap, current-base re-verification, preserved merge gates, or fixed-category error detail.

The follow-up test assertion for a thrown watcher also received a non-author pass: the exception text is intentionally suppressed, and the audit records only `error:handoff` plus `unclassified-read-error`.

**Reviewer:** /root/review_merge_retry_final (non-author) CONCUR at 9dfbcc4289b0dc3c3a12e14db8a9019931aab125

## Evidence pointers

- #4458: `contexts-unverifiable` refusal, not retried.
- #4473: `status-pending` survived after hosted checks later succeeded; the prior #4530 change covers the main-green reoffer case.
- #4461: successful record became based on an older main head and required an operator front.
- Focused tests added in `tests/unit/localVerify/strandedGreenReoffer.test.ts` and `tests/unit/merge-runner.test.ts`; not run by author per coordinator direction.

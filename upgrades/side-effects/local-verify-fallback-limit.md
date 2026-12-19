# Side-Effects Review — Stopping Repeated Verification Requests

**Version / slug:** local-verify-fallback-limit

**Date:** 2026-12-19

**Author:** Scaling the Test Line

**Second-pass reviewer:** Increasing Throughput (non-author)

**Change class:** correction — corrects: observed: the tenth refusal of an ordinary verification request raised a warning while automatic requests continued every ten minutes — surface: Local Verify scheduling

## Summary of the change

After ten attempts to request a fresh check for a dependent change, the verifier stops asking automatically and alerts the operator.

## 1. Over-block

An interrupted request can use one of the ten attempts. The limit belongs to a retained request for the same change and revision.

## 2. Under-block

Restart before a failed settlement is saved can repeat a request within the remaining budget. A storage warning can survive a restart. There is no exactly-once guarantee.

## 3. Level-of-abstraction fit

The coordinator saves the attempt before sending the request. A failed save blocks dispatch. A failed settlement write leaves the request visible. Check the queue and latest result before retrying manually.

## 4. Signal vs authority compliance

A notice grants no merge authority. The normal verification and landing checks still apply.

## 4b. Judgment-point check (Judgment Within Floors standard)

The operator decides whether to take over after checking the queue. No timeout authorizes a pass.

## 5. Interactions

The coordinator owns the saved count. Workers do not grant additional attempts.

## 6. External surfaces

Only the existing operator notice and verification status surfaces are used.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

An interrupted request can use one of the ten attempts. The limit belongs to a retained request for the same change and revision.

## 7. Multi-machine posture (Cross-Machine Coherence)

The coordinator owns the saved count. Workers do not grant additional attempts. Compare verifier versions after updating the coordinator and peers.

## 8. Rollback cost

Use the direct verification request after checking whether the last attempt succeeded. To restore the previous automatic behavior, drain verification and roll back the verifier on all machines together. The previous version can retry indefinitely.

## Migration parity

Existing saved requests retain their counts. No new setting is needed.

## Unverified, stated plainly

Focused checks passed 4,175 unit cases on a complete rerun after a timeout, plus 96 integration and 81 end-to-end cases in the original run. All five mock Pi cases passed. Full verification still owes 549 integration and 513 end-to-end files. Restart before a failed settlement is saved can repeat a request within the remaining budget. A storage warning can survive a restart. There is no exactly-once guarantee.

## Seen before

- **Searched:** The ordered verification review and the local-verify-shard-ceilings review in upgrades/side-effects.
- **Found:** The 2026-12-18 local-verify-shard-ceilings review covers capacity within a run. The 2026-12-19 ordered verification review covers queue placement and fallback.
- **Differs:** After ten attempts to request a fresh check for a dependent change, the verifier stops asking automatically and alerts the operator.

## Second-pass review

**Reviewer:** Increasing Throughput checked the reservation and settlement corrections and the interruption tests. The review covers code. Check the final composition before issue.

## Class-Closure Declaration

- **unbounded-self-action** — closure `guard`, enforced by `src/localVerify/LocalVerifyService.ts#nextStackFallbackAttempt`. The coordinator reserves at most ten automatic requests per retained change and revision. The tenth refusal stops automatic requests. tests/unit/self-action-convergence.test.ts exercises the registry bounds for fallback, confirmation, train planning and slot recovery.

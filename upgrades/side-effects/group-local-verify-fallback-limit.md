# Side-Effects Review — Group: Stopping Repeated Verification Requests

**Version / slug:** group-local-verify-fallback-limit

**Date:** 2026-12-19

**Author:** Scaling the Test Line

**Second-pass reviewer:** Increasing Throughput (non-author)

**Change class:** correction — corrects: observed: the tenth refusal of an ordinary verification request raised a warning while automatic requests continued every ten minutes — surface: Local Verify scheduling

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Stopping Repeated Verification Requests | local-verify-fallback-limit.md | Studio focused checks and mock Pi |

## Decision points

The coordinator saves the attempt before sending the request. A failed save blocks dispatch. A failed settlement write leaves the request visible. Check the queue and latest result before retrying manually.

## Signal vs authority

Only normal landing checks can accept a change.

## Multi-machine posture

The coordinator owns the saved count. Workers do not grant additional attempts.

## Rollback cost

Use the direct verification request after checking whether the last attempt succeeded. To restore the previous automatic behavior, drain verification and roll back the verifier on all machines together. The previous version can retry indefinitely.

## Seen before

- **Searched:** The ordered verification review and the local-verify-shard-ceilings review in upgrades/side-effects.
- **Found:** The 2026-12-18 local-verify-shard-ceilings review covers capacity within a run. The 2026-12-19 ordered verification review covers queue placement and fallback.
- **Differs:** After ten attempts to request a fresh check for a dependent change, the verifier stops asking automatically and alerts the operator.

## Second-pass review

**Reviewer:** Increasing Throughput checked the reservation and settlement corrections and the interruption tests. The review covers code. Check the final composition before issue.

## Class-Closure Declaration

- **unbounded-self-action** — closure `guard`, enforced by `src/localVerify/LocalVerifyService.ts#nextStackFallbackAttempt`. The coordinator reserves at most ten automatic requests per retained change and revision. The tenth refusal stops automatic requests. tests/unit/self-action-convergence.test.ts exercises the registry bounds for fallback, confirmation, train planning and slot recovery.

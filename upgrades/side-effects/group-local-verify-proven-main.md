# Side effects of reusing a proven main result

**Version / slug:** local-verify-proven-main
**Date:** 2026-12-21
**Author:** Echo
**Change class:** correction — corrects: observed: a verified change lost its connection to main when a release arrived between polls — surface: the coordinator checks the release against its parent and retains independent verification limits across restarts

## Summary of the change

The coordinator can follow a certified release back to the change it contains. It stores the independent check’s completion time and the number of credits spent. The Studio can accept an active, proven receipt when deciding whether to help with another change.

## Related work

This follows #4932 for the Studio opening, #4563 for the landing association and independent baseline, and #4615 for retry history. The December 21 decision dd95fb8b preserves the existing five credits and 24 hours while permitting partial history. The ordinary receipt and proof checks still apply.

## Decision-point inventory

The coordinator checks the parent, tested tree, release contents, actual main head, age, repeat files, ownership and pending work. A signed credit consumes one use before health publication. A release that inherits that credit consumes no additional use. Recovery checks the original clock and count again.

## 1. Over-block

An unreadable account, contended lock or interrupted write can require an extra full verification. A fresh independent result can establish a new baseline.

## 2. Under-block

Incomplete history could conceal a previous retry. The approved change permits that uncertainty for signed success. Recorded repeats remain grounds for refusal. The verifier still needs the full passing result and a qualifying baseline.

## 3. Level-of-abstraction fit

The service owns the health decision. The budget stores only the time, count and information needed to validate them. It cannot certify a commit.

## 4. Signal vs authority compliance

The activity log describes the decision. Only current protected reads and qualifying local or signed evidence can support it.

## 4b. Judgment-point check

The five uses and day limit remain fixed by the existing policy. A recorded repeat is a positive observation. Absence of complete retry history cannot establish a clean history.

## 5. Interactions

A new mandatory run, lost lease or changed main takes precedence. An interrupted write may consume one use even when publication fails. Main priority, red confirmation, repair and freeze behavior remain in force.

## 6. External surfaces

There is no new API. The coordinator may read a release parent. Storage adds a small JSON balance and a SQLite lock in the local verification state directory.

## 6b. Operator-surface quality

The audit distinguishes restored accounting from an accepted receipt. Inspect the head, lease, signed attempt and remaining balance when a full check is scheduled.

## 6c. Delight the user

When the coordinator can prove the current result, it can use the available computer for another change.

## 7. Multi-machine posture

The Studio remains the single writer. An epoch change preserves valid accounting on that machine. Neither a different machine nor an incompatible verifier can inherit it.

## 8. Rollback cost

Drain active work and restore matching builds. Require an independent check before resuming credit on a changed verifier. Leave the files intact for inspection.

## Conclusion

The effect on capacity depends on when the other checks allow reuse. A count of qualifying signatures alone cannot predict that effect.

## Second-pass review

**Reviewer:** Operations

Operations identified differences between completion and processing times and a missing durable link to the release on restart. The revision uses the completion time and rechecks the release and its landing.

Operations verified the eight source, registry and test entries in f9881b74 against 34ed650e, including the durable veto on failed invalidation, debit audit and distinction between queued diagnostics and mandatory full checks. This covers source only.

## Evidence pointers

See tests/unit/localVerify/LocalVerifyService.test.ts, tests/unit/localVerify/mainCreditBudget.test.ts, tests/integration/local-verify-proven-main.test.ts and tests/e2e/local-verify-proven-main-lifecycle.test.ts.

## Class-Closure Declaration

The coordinator records the cost of a signed credit before changing health. The tests cover interrupted writes, restarts, ownership changes and conflicting stored counts.

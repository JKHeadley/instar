# Preserve the last verified version through a lease change

**Version / slug:** main-green-lease-order

**Change class:** correction — corrects: observed: a late successful check replaced a newer green after the coordinator reacquired its lease in the signed landing fixture — surface: main verification history and credit

## Summary of the change

Keep the saved green when a late check covers an earlier commit. The coordinator now checks every different successful head against the persisted result, even after its temporary credit list resets. This extends the ordering correction in #4689 under docs/specs/local-verify-merge-authority.md.

## Seen before

Searched: main-green-retained | main-green-order | landing-parent-not-last-green in main, the Studio journal and the earlier landing record.
Found: 2026-12-13, #4689 protects a result still on the credit list. The Studio service that later lost credit for #4699 predates that change.
Differs: 2026-12-14, the signed landing fixture on 4d39a70b lost protection after a lease reset. That case fails even with #4689 present. No lease reset is attributed to the earlier incident.

## Decision-point inventory

LocalVerifyService.completeMain checks successful local and peer results. The bare clone answers first. Only unknown ancestry permits a direct parent lookup, then a comparison of the two exact commits. Only a matching base and merge base with ahead status can advance by comparison. The existing callback checks state again at the write.

## 1. Over-block

If both sources lack history the saved green stays put. A later successful verification with readable history can advance it. This may defer credit and leave main suspect.

## 2. Under-block

Negative ancestry, an unrelated branch or a wrong base cannot advance the record. The unchanged failure and error paths retain their retry and red rules.

## 3. Level-of-abstraction fit

The persisted result outlives the temporary credit budget. Check ordering at the common completion point for both sources.

## 4. Signal vs authority compliance

The comparison proves order only. It cannot grant a pass or replace test evidence.

## 4b. Judgment-point check

The existing audit reports a retained result and whether the state changed or descent was unproved. No arrival timestamp decides order.

## 5. Interactions

Local corroboration accounting and run history precede the write. Independent equal-tree credit still requires the saved parent at the write. Concurrent changes can cause a forward result to be retained until a later check.

## 6. External surfaces

At most one additional read-only GitHub comparison per distinct successful result with missing local history and insufficient parent evidence. It uses the existing repository client and timeout.

## 7. Multi-machine posture

A peer may finish ahead of the coordinator clone. Use the existing coordinated verifier rollout. No installation or live service change is part of this patch.

## 8. Rollback cost

Revert the change and coordinate the verifier version. No migration is needed. Reverting reopens the lease-reset case.

## Second-pass review

**Reviewer:** Gap Fixes (Echo), non-author, CONCUR for screening on 837188ef. The first review identified missing peer history. The revised candidate handles a gap of multiple commits and keeps the saved result when neither source can prove descent.

## Evidence pointers

The two localVerify unit suites passed all 526 cases in an isolated source fixture. The new lease-reset ancestor case failed on unchanged source. The peer cases use a simulated GitHub response. Normal screening and complete verification remain required.

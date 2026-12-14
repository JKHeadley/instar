# Side-Effects Review — Keep proposed Orders out of deadline reminders

**Change class:** correction — corrects: observed: unconfirmed Orders appeared overdue in commitment views and qualified for deadline reminders — surface: commitment lists, mobile overdue indicators and deadline notices

## Seen before

- **Searched:** I checked the history of Orders, commitment deadlines and late notices for earlier fixes to unconfirmed proposals.
- **Found:** On 2026-12-07, PR #4325 introduced Orders and issuer confirmation. On 2026-12-13, PR #4695 narrowed which dated messages create proposals.
- **Differs:** This fix checks confirmation when showing deadlines and deciding whether to send reminders. It also covers existing proposals and replicated records without changing how messages are captured.

## Summary of the change
A dated handoff can create a proposal. Until the issuer confirms it, the proposed date belongs in Orders. Generic commitment lists, the mobile overdue indicator and reminder checks now distinguish proposals from commitments.

## Decision-point inventory
The existing Order history determines confirmation. The deadline projection runs before reminder eligibility and mobile ranking. Replica validation runs on receipt and on reads of older snapshots.

## 1. Over-block
A malformed peer Order loses its actionable dates in the view. Its commitment remains visible. A valid confirmation restores ordinary eligibility on the next read. Ordinary commitments without an Order pass through unchanged.

## 2. Under-block
Older clients reading raw commitment storage can still interpret the proposed date as a deadline. This change covers server list views and the two reminder decisions. It does not retract notices already sent.

## 3. Level-of-abstraction fit
One helper projects deadline fields from the Order model. It leaves the source record intact. Mobile uses the existing overdue predicate.

## 4. Signal vs authority compliance
Capture suggests an Order. Only the recorded issuer decision changes its confirmation state. No text classifier can authorize a reminder.

## 4b. Judgment-point check
The existing replay function resolves recorded events. No new interpretation of the handoff or inferred approval enters that decision.

## 5. Interactions
Confirmation, dismissal, expiry and storage retain their current behavior. The nested date remains available for issuer review. This adds no scheduler or retry.

## 6. External surfaces
The commitments API omits actionable deadline fields on proposals. Existing clients that need proposed dates can read the nested Order. No new endpoint or permission is introduced.

## 6b. Operator-surface quality
An issuer can still find a proposal in Orders and confirm or dismiss it. A past proposed date alone no longer calls for attention as overdue work.

## 6c. Delight the user
People see fewer false reminders while retaining the original request for review.

## 7. Multi-machine posture
CommitmentsSync validates replicated Order blocks during ingestion and again for stored replicas. Local and merged lists apply the same projection. Machines on older versions can still show false deadlines until updated.

## 8. Rollback cost
Revert the commit and restart on the previous version. No schema change or backfill is required. A malformed peer row sanitized at ingestion needs a fresh valid snapshot to recover its dates.

## Conclusion
The change is limited to deadline interpretation and validation. It leaves assignment and confirmation authority with the issuer.

## Evidence pointers
The integration test follows a proposal through confirmation. The lifecycle test checks the merged view and dismissal. CommitmentsSync and late-notice unit tests cover malformed peer records and reminder eligibility.

## Class-Closure Declaration
The projection has no self-triggering action. It runs once per read or existing reminder check and emits no follow-up work.

## Second-pass review

**Reviewer:** Identity and Security concurred on December 12 for booked testing after checking replica validation, mobile ranking and the mixed-row test. An independent reviewer also concurred on the rebased change.

Concur with the review. The independent reviewer checked tree a2e5. Both reminder checks and list views suppress actionable dates for proposals. Validation covers incoming and stored replicas. Confirmation restores ordinary eligibility subject to topic and ownership checks. The review covered code and documentation only.

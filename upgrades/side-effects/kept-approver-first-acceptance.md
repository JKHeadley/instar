# Side-Effects Review — Kept approver may take the first device acceptance

On December 15, the Chief interpreted the owner’s reply as approval and authorized preparation. The release coordinator checked the question and reply before assigning the change to group F. The scope is limited to the original approval key of a previously eligible owner iPhone when no device currently approves.

**Change class:** correction — corrects: observed: Echo had two remotely paired devices and no way to turn on app approvals on December 6 — surface: `recordDeviceAcceptance` first-acceptance eligibility and the setup words in `approvalDelivery`.

## Second-pass review

**Reviewer:** Echo Bugs independently reviewed the repair and concurred on the owner hold, key retirement, phone restriction and first acceptance race. The mixed-version limitation is recorded below.

Only this review record changed after the independent review.

## Summary of the change

Live finding on Echo (2026-12-06): zero device-acceptance records; both owner devices were paired remotely (Telegram DM, and a Mac added from the iPhone), so neither is `localInstall`/`firstPairing`; both are kept approvers under the 4 Dec approver-mark migration. Result: approvalDelivery stays `setup`, requests come back `awaiting-acceptance`, and the app's request link opens nothing (it requires this device's acceptance).

The repair uses one result from `approverPresenceKey` for the key hash and eligibility. A held owner record or a retired key yields neither. The direct-read ratchet is unchanged. The fake chat sender now uses the nullable return type of DirectChatPort so the three simulated delivery failures type-check.

Now `deviceSnapshot` sets `keptApprover` for an active owner phone whose current presence key is in the migration's kept list (`isKeptApprover`). `recordDeviceAcceptance` lets such a phone take the first acceptance under the same conditions as a local install: no acceptance current, the device's own presence key, its fingerprint, a valid key policy. It is recorded `via: 'kept-approver'` and reserves the same `tj:device-acceptance:first:<n>` key. `approvalDelivery`'s setup words treat a kept phone like a first-pairing phone.

## Decision-point inventory

One decision point widens: first-acceptance eligibility, from {local install, phone approved by the local install} to that set plus {kept-approver phone}. Every other check is unchanged.

## 1. Over-block

During a mixed-version rollout, an older machine handling approvals counts only local first acceptances. After a retained phone withdraws its first acceptance, that older machine may reuse an occupied reservation and refuse a new local pairing. Updating the machine restores the shared count. This can delay approval without granting extra access.

## 2. Under-block

Who newly qualifies: only phones in the kept list, which `migrateApprovers` writes once (devices holding a presence key before the approver-mark release, approved before the cutoff) and `tightenApproverCutoff` only shrinks; `markApproverForTest` is test-only. A removed key (`retiredIn`) or a revoked/inactive device is excluded (`isKeptApprover`, `active`). The route still requires the device to pass the approver gate and a fresh presence signature over the exact action line. Kept approvers can already approve owner permission slips today; this lets them opt in to trust-raise approvals too, by their own signature.

## 3. Level-of-abstraction fit

Eligibility lives where the existing first-acceptance rule lives (`recordDeviceAcceptance`), fed by the device snapshot that already carries `localInstall`/`firstPairing`.

## 4. Signal vs authority compliance

docs/signal-vs-authority.md: the authority stays the device's own presence signature; the kept list is existing authority (§3.6), not a new heuristic.

## 4b. Judgment-point check

None: set membership on a durable list.

## 5. Interactions

`DeviceAcceptanceRecord.via` gains `'kept-approver'`; readers only special-case `local-override` (route note) and `local-install` (first key count, updated to count both). The app shows `via` only for `local-override`.

## 6. External surfaces

`POST /mobile/trust/device-acceptance` can answer `recorded` with `via: 'kept-approver'`. No schema, config or route change.

## 7. Multi-machine posture

The kept list is per machine (`isKeptApprover` reads this machine's state); acceptances are recorded by the serving-lease holder only, as before, and replicate through the trust journey store.

## 8. Rollback cost

Revert the PR. Acceptances already recorded with `via: 'kept-approver'` stay valid records (the field is informational); withdraw them from the app if wanted.

## Evidence

`tests/unit/trust-journey-device-approval.test.ts` (kept-approver block, 5 tests) and `tests/unit/mobile-trust-approval-routes.test.ts` (two snapshot tests for hold and retirement plus four route tests: kept phone accepted, unkept phone refused, kept phone with a swapped key refused, kept Mac refused). Stated limit: the server cannot tell a Secure Enclave key from a software key (the app reports the key policy; no attestation). It guarantees only that the kept key is the exact key enrolled before the migration (set once, replacement refused for approvers, kept hash must match). Computers remain excluded because the server cannot verify that a Mac uses a biometric key.

## Seen before

- **Searched:** main history for recordDeviceAcceptance, first approver claims and the approver routes.
- **Found:** 30 Nov 2026: first approver claims revalidated after peer checks; 6 Dec 2026: paired test phones kept as approvers (#4372); 10 Dec 2026: local approver removal allowed before owner-key setup (#4538).
- **Differs:** none of those let a kept, remotely paired device take the first acceptance; this does, and still needs the owner tap.

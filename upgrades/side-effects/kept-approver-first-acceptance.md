# Side-Effects Review — Kept approver may take the first device acceptance

Version / slug: kept-approver-first-acceptance. Date: 2026-12-06. Author: echo. Governing specs: docs/specs/app-trust-approval.md §A (first acceptance), mobile-approver-mark §3.6 (kept approvers). Decision basis: Chief of Staff ruling 7e425fea / 43908f31 (2026-12-06 11:59 and 12:03 PT); the owner is told in the 1 PM report and the change lands through the normal line with independent review. Second-pass reviewer: required (widens who may take the first acceptance).

**Change class:** correction — corrects: app-trust-approval first acceptance (no remote-paired owner could ever accept) — surface: `recordDeviceAcceptance` first-acceptance eligibility and the setup words in `approvalDelivery`.

## Summary of the change

Live finding on Echo (2026-12-06): zero device-acceptance records; both owner devices were paired remotely (Telegram DM, and a Mac added from the iPhone), so neither is `localInstall`/`firstPairing`; both are kept approvers under the 4 Dec approver-mark migration. Result: approvalDelivery stays `setup`, requests come back `awaiting-acceptance`, and the app's request link opens nothing (it requires this device's acceptance).

Now `deviceSnapshot` sets `keptApprover` for an active owner phone whose current presence key is in the migration's kept list (`isKeptApprover`). `recordDeviceAcceptance` lets such a phone take the first acceptance under the same conditions as a local install: no acceptance current, the device's own presence key, its fingerprint, a valid key policy. It is recorded `via: 'kept-approver'` and reserves the same `tj:device-acceptance:first:<n>` key. `approvalDelivery`'s setup words treat a kept phone like a first-pairing phone.

## Decision-point inventory

One decision point widens: first-acceptance eligibility, from {local install, phone approved by the local install} to that set plus {kept-approver phone}. Every other check is unchanged.

## 1. Over-block

Nothing newly refused.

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

`tests/unit/trust-journey-device-approval.test.ts` (kept-approver block, 5 tests) and `tests/unit/mobile-trust-approval-routes.test.ts` (4 route tests: kept phone accepted, unkept phone refused, kept phone with a swapped key refused, kept Mac refused). Stated limit: the server cannot tell a Secure Enclave key from a software key (the app reports the key policy; no attestation). It guarantees only that the kept key is the exact key enrolled before the migration (set once, replacement refused for approvers, kept hash must match). Computers are excluded for that reason (Chief ruling c74baf1b: kept-Mac extension parked until the server can verify a biometric key).

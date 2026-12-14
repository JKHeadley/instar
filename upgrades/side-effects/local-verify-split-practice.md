# Side-Effects Review — Comparing a split test run

**Version / slug:** `local-verify-split-practice`
**Date:** `2026-12-14`
**Author:** Echo Scaling
**Change class:** capability — ladder: not applicable: a disabled comparison can record evidence only and has no publication path
**Side effects:** The service exposes its comparison mode and review threshold. A booked comparison writes private evidence on the participating machines. No booking is created by this change.
**Second-pass reviewer:** Small Failures

## Summary of the change

The coordinator checks the combined results of two disjoint assignments against a separately supplied ordinary result. Existing installations default to off. Neither enabling practice nor reading its status launches work.

## Seen before

- Searched: Git history of src/localVerify/peerResultSignature.ts and the result import path for machine signature checks.
- Found: 2026-12-12, #4626 separated verification of machine signatures from the identity store.
- Differs: The practice protocol uses that verifier for five separate kinds of evidence. None is accepted as an ordinary peer result.

## Decision-point inventory

The booking supplies live pins and restrictions. Each host derives the manifest and checks the assignment. The coordinator verifies both originals before allocating the shared retry budget. The host consumes each grant before running it. The coordinator checks the combined result once and compares it with the ordinary result for the same inputs.

## 1. Over-block

Unknown runner errors, signals and missing evidence exclude a comparison. Interrupted generations stay closed to replay. Report these counts alongside agreements. The ordinary run proceeds independently.

## 2. Under-block

A trusted supervisor must restrict access to the signer and evidence directory and enforce cancellation. The ordinary reference, reservation ownership and runtime restrictions require independent adapters before live use. A successful fixture cannot establish these properties on two machines.

## 3. Level-of-abstraction fit

The evidence checker validates raw rows before the ordinary parser combines them. The comparison uses the existing lane evaluator and retry limits.

## 4. Signal vs authority compliance

The journal records observations. Practice has no status writer, merge handoff, production completion, trust update, main credit or retry-history writer.

## 4b. Judgment-point check

A difference resets the series. After thirty matching distinct trees, the evidence still requires human review. No result can activate a production decision.

## 5. Interactions

Validation requires current lease and reservation generations, machine keys and matching verifier, policy and runtime. Scope changes invalidate outstanding evidence. Different verifier versions may require coordinated upgrades before paired work.

## 6. External surfaces

The authenticated GET /local-verify/split-practice endpoint returns only the mode, crediting flag and review threshold. The server exposes no start or signing endpoint. Reports may contain sensitive assertion text and stay in the private practice directory.

## 7. Multi-machine posture

Both machines retain original evidence before retrying. A surviving report is preserved if its partner fails. A missing or revoked signer prevents agreement. This change does not install a transport or change trust.

## 8. Rollback cost

Disable practice, stop new bookings, confirm the supervisors have stopped their work and retain evidence for review. Revert the release to remove the status route. No installation migration or production record repair is required.

## Conclusion

Keep practice off until the booked adapters and evidence isolation have been verified. No release decision depends on this comparison.

## Earlier review (if required)

Identity reviewed the practice boundary on 14 December 2026. Publication requires a separate design and approval.

## Evidence pointers

- tests/unit/splitEvidence.test.ts and tests/unit/splitPractice.test.ts cover manifest, evidence, retry and replay decisions.
- tests/integration/local-verify-routes.test.ts and tests/e2e/local-verify-peer-works-through-restart-lifecycle.test.ts cover the status surface and lifecycle.

## Second-pass review

**Reviewer:** Small Failures (non-author), 14 Dec 2026. CONCUR on e0a62830 for practice mode by static inspection. Named exclusions, interruption detection, per-file caps and sequencing, single consumption, reversed arrival and skipped-file fixtures resolve the four earlier findings. The reviewer did not run suites.

**Reviewer:** Small Failures (non-author), 14 Dec 2026. CONCUR on the second revision by static inspection of the review summary, private journal reader and specification scope. The reviewer did not run suites. Report the proportion excluded beside the streak. A coordinator key retired by review time can invalidate previous receipts and reset the streak.

### Reading the evidence

Use the entire ordered booking ledger. Show the number of bookings, agreements, disagreements, exclusions by reason, exclusions as a share of all bookings and the current streak of distinct trees. Report the share as unavailable for zero bookings. Reconcile the totals before review. Missing evidence on difficult trees can bias the comparison. Investigate each exclusion and repeat the affected scenario with a new booking. The count alone never authorizes use.

The summary verifies the coordinator's assignment and terminal signatures at review time. A retired or revoked coordinator key can invalidate older receipts. Preserve those records and report the interruption. Never backdate the check to recover the count. The summary does not independently recheck a peer's original signature after rotation.

# Side effects of sharing the next verification with a booked worker

**Version / slug:** local-verify-rental
**Date:** 2026-12-21
**Change class:** capability — ladder: entry: localVerify.peerSlots

## Summary of the change

The Studio can reserve a predicted second change for the Mini while the M5 verifies its predecessor. The Mini splits the tests with a booked Linux guest. The Studio remains responsible for main and for publishing results. The change adds a machine route and durable records for each booking.

## Related work

The local coordinator option in #4932 and the ordered peer and pair credit specifications establish how earlier changes must land before a prediction counts. The new arrangement uses two distinct remote workers. The original version 1 local opening keeps its existing limit.

## Decision-point inventory

An explicit version 2 activation must match the permission, lease, identities, policy, verifier, time window and remaining allowance. The first change must still be eligible. The second worker must be vacant and advertise a usable booking. The Studio records the reservation before sending the request. The Mini spends the booking before requesting a guest key. A further opening requires settlement of the previous attempt and another eligible booking.

The Mini checks the assigned files, dependency lock, predicted tree and signed guest answer before combining reports. The Studio checks the Mini signature, guest evidence, assignment, actual predecessor landing and current tree. A conflicting record prevents publication. Recovery can repair a missing proof only for a unique matching journal entry.

## 1. Over-block

A lost reply or a crash before key registration can consume a booking. An unresolved claim prevents another rental even after a file replacement. Keep ordinary verification available and investigate the outstanding resource separately.

## 2. Under-block

A reused generation, changed plan, ambiguous file filter or substituted answer could make incomplete testing look successful. The booking transaction, exact assignment, signed reports and inventory checks address these failures. A worker signature establishes who supplied an answer. Correct guest provisioning, isolation and trusted execution still need independent evidence.

## 3. Level-of-abstraction fit

The Studio chooses work and controls publication. The Mini owns file assignment and evidence storage. The external controller owns the provider interaction. A successful route response alone proves neither a test pass nor resource deletion.

## 4. Signal vs authority compliance

Peer status is a hint. The Mini must reconfirm its private booking and claim it exactly once. The authenticated machine route accepts a paired worker and checks its configured local listener. It signs the response with the request, nonce and both machine identities. A settlement statement can close a resource claim only.

## 4b. Judgment-point check

The opening ends 65 minutes after the first dispatch. Neither host can grant itself extra retries. Operators must decide whether the measured useful completions justify the cost and whether the external controller and deletion safeguards are ready before activation.

## 5. Interactions

Main retains priority on the Studio. A health hold, changed lease, missing predecessor or changed predicted tree can invalidate work already paid for. A busy or unbooked helper cannot take the second assignment. Preserve ordinary routing for the first worker and the existing receipt check for the local helper.

## 6. External surfaces

The authenticated machine endpoint `POST /local-verify/rental/v1` forwards prepare, run, status and settlement messages to a private Studio socket. The Mini advertises generation, expiry and booking digest. Its executable path and file list remain local to the booking process. The controller receives the partition needed to run the assignment. Only public project inputs are intended for the guest. Verify that provider credentials and Studio access keys stay on the Studio.

The state directory gains `rental-controller.json`, `rental.sock`, `rental-booking.json`, `rental-owner.sqlite` for foreground ownership and `rental.sqlite` with its journal. Signed answers retained for replay can grow with the number of bookings. Preserve the spent generation when maintaining this store.

## 6b. Operator-surface quality

No new user interface is included. During an incident, match the attempt, generation, assignment digest and provider server to distinguish an incomplete test from an outstanding resource. Keep the deletion deadline visible independently of the test process.

## 6c. Delight the user

An accurate prediction can shorten the wait for a second change without taking the Studio away from main. Report useful results separately from speculative starts.

## 7. Multi-machine posture

The Studio, M5 and Mini require compatible builds, distinct worker identities and current permissions. The Mini verifies the guest evidence and signs the aggregate. Only the Studio publishes. The external Mini proxy must verify the Studio response and nonce before accepting a lost-controller settlement. The provider inventory, timers and charges must be independently reconciled.

## 8. Rollback cost

Withdraw permission for new attempts, drain active work and preserve the claims and evidence. Keep deletion timers active through independent confirmation of zero remaining servers. Restore compatible builds together after settlement. Unused bookings should expire without a launch.

## Conclusion

Installation alone starts no rental. A measured comparison must count attempts, matched landings, useful completions, failures, repeated work and billed server time. No speed or cost improvement has been established for this draft.

## Second-pass review

**Reviewer:** Operations

Operations checked the private source at d238190b and all ten files in receipt 79d10fe5. The review found a race between foreground completion and recovery. The corrected implementation holds a separate ownership transaction. The Mini controls covered normal completion and process death. Review of the final rebased package and live rehearsal remain separate.

## Evidence pointers

The proposed checks are in `tests/unit/localVerify/rentalActivation.test.ts`, `rentalBooking.test.ts`, `rentalEvidence.test.ts` and `rentalRunner.test.ts` in the same directory, `tests/integration/local-verify-rental.test.ts`, `tests/integration/machine-routes.test.ts` and `tests/e2e/local-verify-rental-lifecycle.test.ts`. These are test locations. Results for the final package remain pending.

## Class-Closure Declaration

The `unbounded-self-action` class is closed by a `guard`. The Mini spends the booking before requesting a guest key and blocks reuse while settlement is outstanding. The `ratchet` check in `tests/unit/localVerify/rentalEvidence.test.ts` covers this limit. The restart case attempts to reuse a spent generation after interruption before key registration.

The proposed guard against unbounded repeated action is the durable claim before launch. The evidence tests exercise the crash before key registration and a later attempt to use the same generation. The lifecycle fixture exercises publication recovery. A live provider cleanup claim requires separate evidence.

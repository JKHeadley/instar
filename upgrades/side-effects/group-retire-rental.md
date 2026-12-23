# Side-Effects Review — Retiring a Failed Rental

**Version / slug:** `group-retire-rental`
**Change class:** correction — corrects: observed: a rental error without a joined report keeps the remote reservation indefinitely — surface: local verification of signed peer results

## What this composition holds

One controller stopped before it joined the reports. The coordinator rejected the signed error each minute and kept the worker reserved. The next ordinary change had to wait for a stopped server recovery.

## Decision points

The coordinator still verifies the worker signature and request digest, checks the record and requires a booked train with no slot number. A terminal error without a rental report can now pass that last report check. Every supplied report still needs to validate. Success and test failure still require joined evidence.

## Self-action

The coordinator still checks that the worker exited before it releases the reservation. The existing fallback can queue the change for ordinary verification. This adds no rental, retry loop or provider call.

## Class-Closure Declaration

An incomplete run can end only its matching attempt. The paired run retains the signed error. The regression exercises a controller error with empty lanes while the first change is running and checks that the second reservation clears without a successful record.

## Signal vs authority

The signed error establishes completion. Only successful evidence can earn credit or support a landing. A silent worker or invalid signature cannot take this path.

## Multi-machine posture

The coordinator makes the decision. Update the coordinator and both workers together because the verifier fingerprint changes. No setting or saved format changes.

## Rollback cost

Restoring the prior verifier on all three machines brings back the risk of a stuck reservation after a controller error. No data migration is required.

## Related work

The cause of the controller exit is still unknown. Diagnostic logging and provider cleanup are separate from queue retirement.

## Second-pass review

**Reviewer:** Ladder Operations checked the three-file code and fixture patch 8cfef132 against 003fec91. The review confirmed the matching checks and both success requirements for credit. The lifecycle test still needs its scheduled run.

## Constitutional review

The review raised two questions about simplicity and access.

**simplestRobustRoute** We removed the requirement for a missing report only for signed terminal errors. The existing exit check, fallback and credit rules already handle the rest. Adding a timeout or a new cancellation route would require another way to decide whether a worker has stopped.

**Team posture** The assigned worker reports its own result and the coordinator manages the reservation. Access to results follows the existing local verification permissions. There is no new sharing by default and no new way for a team member to change a result.

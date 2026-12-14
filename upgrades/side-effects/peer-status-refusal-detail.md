# Side-Effects Review — Explain why a verification peer is unavailable

**Version / slug:** `peer-status-refusal-detail`

**Change class:** correction — corrects: observed: ACT-2743, a refused status read was reported as unreachable and an older verifier mismatch lost both fingerprints — surface: the lead's out-of-line report and scheduled alarm

## What changes

A fresh 401 or 403 from the peer status route supplies only its status. The lead records auth-refused and the status even if the body fails. Network failure, other non-200 responses and stale breaker evidence keep the old fallback. A missing component block with unequal, well-formed verifier fingerprints now shows both values in the existing skew reason. The response contains no reliable release number for this older format. No release is inferred.

## Decision-point inventory

- A refused read leaves observed false and supplies no skew causes. It cannot close or start a repair.
- The existing legacy comparison still requires both policy and verifier fields. Policy-only disagreement, an invalid fingerprint or equal fingerprints produce no build comparison. Persisted values are validated again before display.
- Status details never select work or authorize a repair. The existing new-reason rule can issue one reminder for a transition between unreachable and refused. A 401 changing to 403 retains the same reason code.
- The current status explanation takes precedence over an old skew row in the alarm. The row and its repair history remain available in the skew view.

## 1. Over-block

No new machine is removed from service. The same non-200 responses already kept a machine out.

## 2. Under-block

No new machine is admitted. A refused response body contributes no peer evidence. The service still checks its own admission conditions.

## 3. Level-of-abstraction fit

The status reader preserves the HTTP result. The existing classifier and renderer carry it into the episode and first scheduled alarm. The peer protocol and server entry point are unchanged.

## 4. Signal vs authority compliance

These fields are diagnostic only. The skew cause, signature checks, repair eligibility and retry budgets stay unchanged.

## 5. Interactions

The leader updates the current reason details on each tick. Normal acknowledgement and reminder rules still apply. The status reader cancels an unused refusal body. Probe and repair calls retain their existing response handling.

## 6. External surfaces

The out-of-line endpoint adds an optional numeric status or a pair of validated verifier fingerprints. The alert contains no raw refusal text. The existing awareness note explains the limits.

## 7. Multi-machine posture

Older peers need no update. Existing episodes lacking the extra fields still render. No new configuration or migration is required.

## 8. Rollback cost

Revert the change. Existing optional details have no effect on admission.

## Seen before

Searched: 2026-12-13 peer out of line | components unavailable | peer status auth refused (seen-before.mjs, direct source and six-path claim check)
Found: 2026-12-13, ACT-2743 and the original non-200 classification in LineSteward.ts. The claim check found merged work including #4608 on repair budgets and #4677 on acknowledgement handling. No open path claim appeared.
Differs: This corrects status and fingerprint reporting. Both repair and acknowledgement mechanisms remain in place.

## Coverage

All original tests and the line-steward awareness note are carried. Unit cases cover response status, stale breaker evidence, fingerprints and policy-only skew. Integration covers an unreadable refusal body and the authenticated report. The lifecycle case uses two loopback peers and a controlled clock. The test fixtures now use the declared MachineIdentity type and the pairing-trust actor for temporary pair records. No live pairing changes.

## Self-action

unbounded-self-action: n/a. No new polling, retries, timers or dispatch.

## Second-pass review

**Reviewer:** Increasing Throughput independently reviewed source tree 9096378021e85b0bfbfcd9bd776c76d349a34bd9 over 60deea50 on December 13, 2026 and concurred for screening. The review covered refusal handling, fingerprint validation, episode history, unchanged repair authority and fixture-only pairing changes. Unit, integration and lifecycle results are still required.

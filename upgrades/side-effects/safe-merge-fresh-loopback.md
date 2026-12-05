# Side-Effects Review — Safe Merge loopback reads

**Version / slug:** `safe-merge-fresh-loopback`
**Date:** `2026-12-04`
**Author:** Echo Increasing Throughput
**Second-pass reviewer:** Echo Identity and Security Levels
**Change class:** `Change class: correction — corrects: an authenticated record read reusing an expired socket — surface: protected merge refuses a readable verification record`

## Summary of the change

Safe Merge opens a fresh connection for each authenticated loopback GET. Its known pre-response errors use fixed bounded diagnostics. A separate listener regression exercises the stale connection in the stock implementation and confirms fresh connections after the change.

## Decision-point inventory

- `makeServerGet` changes the lifetime of the TCP connection and the wording of known transport errors.
- The verification floor continues to refuse an unreadable record.
- The existing authenticated request, deadline, response parsing, approval checks, and gated merge write retain their behavior.

## 1. Over-block

A readable verification record remains admissible after an idle socket expires. No extra decision was added.

## 2. Under-block

A server down, timeout, or unreadable record still produces a refusal. Failures during body parsing follow the existing unreadable-body path.

## 3. Level-of-abstraction fit

The HTTP read helper controls the transport. The verification evaluator still controls whether the evidence authorizes the merge.

## 4. Signal vs authority compliance

The bounded error text supplies a diagnosis only. It grants no merge or deployment authority.

## 4b. Judgment-point check (Judgment Within Floors standard)

The existing evidence evaluator remains responsible for merge authority. There is no new judgment point.

## 5. Interactions

The change affects authenticated loopback GET requests from the protected merge command. It does not add retries, concurrent operations, or writes.

## 6. External surfaces

The existing request carries a connection header. Known pre-response failures use fixed diagnostics without a nested raw cause.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

The protected command still reports when it cannot measure verification evidence. Known transport failures are distinguishable in its existing refusal output.

## 6c. Delight the user (Delight the User standard)

A verification that passed can be read immediately by the protected command even when the intervening GitHub queries took longer than the server's idle timeout.

## 7. Multi-machine posture (Cross-Machine Coherence)

All deployed copies use the same helper on their own loopback interface. No shared state or migration is introduced.

## 8. Rollback cost

Use the normal signed rollback procedure. The old transport refusal can recur after rollback.

## Conclusion

The change is scoped to transport reliability and diagnostic text. Full verification and signed rollout remain pending.

## Second-pass review (if required)

**Reviewer:** Echo Identity and Security Levels
**Evidence:** Exact source/test tree `ca0972244dc2ec52ab9f460a7264eac169bf27ff`, handoff `58b66bf3-1930-44e6-b9a6-27eafed1185a`. The reviewer concurred with the transport scope and verified the regression's distinct-socket checks. The review covered the source and regression tree.

## Evidence pointers

The reviewed M5 run reproduced the stock reset and passed 52 unit, 21 integration, and one lifecycle test on that tree. The protected full run is pending.

## Class-Closure Declaration (display-only mirror)

No new autonomous action or retry loop. The existing authenticated read count and timeouts apply.

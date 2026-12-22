# Side effects of waiting for the final pull request check

**Version / slug:** local-verify-completion-open
**Date:** 2026-12-21
**Author:** Echo
**Change class:** correction — corrects: observed: a finished peer result waited through 29 six-second timeouts on the pull request check — surface: the coordinator gives that read up to 45 seconds and continues other work after six seconds

## Summary of the change

The coordinator retains one completion command per pull request until the adapter settles. The original peer address remains part of the check. The underlying GitHub command gets the same 45-second limit. Other reads keep their existing limits.

## Related work

Change #4945 established a 30-second completion limit. This extends it to 45 seconds while preserving the recovery behavior in #4940. The review below covered the earlier design. The reconciled code awaits independent review.

See #4931 for the separate emergency stop repair. This change addresses delayed replies during ordinary verification. The coordinator must still own the assignment when it accepts a result. A peer that has reported completion has answered, even while GitHub is slow.

This replaces the first draft (copen1), which bypassed the ordinary pull request state check. The revised code keeps that check and gives only the final read more time. It leaves the rules for taking back silent attempts and verifying signed results unchanged.

## Decision-point inventory

The coordinator releases the shared poll after six seconds. The original poll owns the marker through completion. The ordinary GitHub state check must return the requested number and an explicit state. The service checks its own head and base revisions again. The pull request API can lag behind main, so its reported base does not decide eligibility.

## 1. Over-block

A slow or inconsistent response can hold the assignment for another poll. Inspect the completion timeout events and compare the current head and main. A closed change still goes through the existing retirement checks.

## 2. Under-block

A reply could arrive after reassignment. Check the exact queue entry, attempt, slot, lease, peer, policy, verifier and revisions before processing it. An expired response cannot authorize a later attempt.

## 3. Level-of-abstraction fit

The poll owns the timer. Only the GitHub adapter interprets the host response.

## 4. Signal vs authority compliance

An open pull request only permits the existing signature and result checks to proceed. It cannot confer verification credit.

## 4b. Judgment-point check

Unrecognized state, missing evidence and a changed assignment all withhold permission.

## 5. Interactions

A slow answer leaves later polls free to check unrelated work. The base check for that assignment resumes when its owner releases it. A stopped service cannot import the late answer.

## 6. External surfaces

The coordinator reads a single pull request through the repository API. It performs no external write.

## 6b. Operator-surface quality

An expired read retains the completion-open phase and attempt identifier in the timeout log.

## 6c. Delight the user

A slow response can complete without requiring another request from the person waiting.

## 7. Multi-machine posture

Only the coordinator changes its wait. Worker signatures and deployment checks are unchanged.

## 8. Rollback cost

Drain active work and restore the earlier builds. There is no new persisted state.

## Conclusion

The extra time applies only to the final read. No throughput gain is assumed.

## Second-pass review

**Reviewer:** Operations

Operations reviewed the revised source and tests in 2c11d5dc. All three lifecycle fixtures replace the ordinary state check. The revised adapter delegates to that check, preserving the replacement and removing the extra base comparison. The longer deadline applies only to completion. Ownership, revision and signed import checks remain separate. This review covers the source only.

Operations also reviewed f5622671 and the final source eee720b2. The independent review reproduced the four source and test blobs and exercised eight adapter cases, including failed spawn, timeout and missing output. Confirmed exit plus expiry allows another read. Unknown exit holds that number while other numbers can proceed.

## Evidence pointers

See tests/unit/localVerify/peerVerifier.test.ts and tests/unit/localVerify/serviceSeams-listOpenPrs.test.ts.

## Class-Closure Declaration

The `unbounded-self-action` class is closed by a `guard`. One poll owns each assignment until the bounded completion read ends. A stale answer cannot complete a fresh attempt. The `ratchet` check in `tests/unit/localVerify/peerVerifier.test.ts` covers this limit. A delayed response at 38 seconds can complete. A response at the 45 second limit cannot import during the next poll.

The coordinator bounds the read and releases the shared poll independently. A second tick cannot start a competing poll for the marker. The delayed completion tests cover both sides of the deadline.

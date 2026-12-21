# Side-Effects Review — the real preflight cleanup test says why it failed

**Version / slug:** `test-real-preflight-says-why`
**Date:** 2026-12-21
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: the real preflight cleanup test file lost full runs of #4864 (20 Dec) and #4920 (21 Dec) on the M5, in different cases; the #4920 case (the descendant) asserted quiescent with no message, so its record does not say which process-list read failed, even after the read repair #4877 — surface: every case in tests/integration/localVerify/realExecPreflight.test.ts names the reason (group read timed out, group unreadable, otherwise a check for a surviving group member) and the whole result when it fails
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: one test file, about fifteen lines, undone by a revert. KNOWN-FAULT REPAIR (cost 2 runs): the file lost #4864 and #4920 a full run each, both on the M5, in different cases.

tests/integration/localVerify/realExecPreflight.test.ts runs the real preflight runner in a detached process group and checks that the group is confirmed quiet. The first case already turned the result's reason fields into its assertion message; the other two asserted the result with no message. #4920 failed in the descendant case ('kills a detached-stdio descendant before confirming quiescence'), which asserted with no message, so its record says only that quiescent was not true. #4864 lost its run in this file in another case.

A small helper, reasonOf(result), now names the reason (group read timed out, group unreadable, or otherwise a check for a surviving group member: it checks for one, it does not prove one) and adds the whole result as JSON. All three cases use it. No assertion, deadline or runner changes: what passes and what fails is the same as before; only the failure message grows.

This is the diagnosis step, not the repair: the read repair #4877 is in the tested base of #4920 and the case still failed, so the next failure must say which read it was before anything else is changed.

## Decision-point inventory

None: a test assertion message only.

## 1. Over-block

None: the assertions are unchanged.

## 2. Under-block

None: the assertions are unchanged.

## 3. Level-of-abstraction fit

The reason is read from the result the runner already returns (groupReadDeadlineKilled, groupReadUnknown, quiescent).

## 4. Signal vs authority compliance

A test message; no authority.

## 5. Interactions

- **Isolated rerun:** unchanged; the file keeps its classification.
- **Other tests:** none read this file.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

machine-local BY DESIGN: a test file; every machine that runs it prints the same message.

## Self-action

unbounded-self-action: none.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the test's name in the Small Failures ledger, the failure receipts and the verifier journal
- **Found:** six failures in nine days: three Studio main checks (retried, passed), #4860 and #4864 on the M5 (20 Dec), #4920 on the M5 (21 Dec); the read repair #4877 landed 20 Dec
- **Differs:** #4920 is the first failure after #4877, and no record names which read failed

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-21; the answer is recorded in the pull request's description.

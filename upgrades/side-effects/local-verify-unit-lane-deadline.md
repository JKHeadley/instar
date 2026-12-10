# Side-Effects Review — Unit-test lane hang limit

**Version / slug:** local-verify-unit-lane-deadline
**Date:** 2026-12-10
**Author:** Echo
**Second-pass reviewer:** `/root/independent_review`

**Change class:** correction — corrects: the 40-minute unit timeout stopped a measured 43-minute run — surface: let the healthy unit suite finish while retaining a fixed hang limit

## Summary of the change

Tier 1, narrow and reversible. The unit-lane deadline changes from 40 to 60 minutes. A focused test pins that value, and the affected scale and timeout tests now derive their expectations from the configured lane deadline. The full verifier remains bounded by its existing 120-minute active-work limit. The deadline remains a constant and participates in the existing policy hash.

## Decision-point inventory

- `LOCAL_VERIFY_DEADLINES.lanes.unit` — modify — allow the unit lane to continue for up to 60 minutes before it is classified as timed out.
- Integration and end-to-end deadlines — unchanged.
- Overall active-work deadline — unchanged at 120 minutes.

## 1. Over-block

A slow unit run may occupy its worker for up to 20 minutes longer than before. The fixed 60-minute deadline and the existing overall limit bound that cost.

## 2. Under-block

A genuinely hung unit run may take up to 60 minutes to time out. This is still bounded; the existing 120-minute total active-work limit remains in force.

## 3. Level-of-abstraction fit

The timeout is a fixed policy constant used by the existing orchestrator. It does not add a new detector or infer a limit from its own runtime.

## 4. Signal vs authority compliance

The verifier already owns lane timeouts. This change adjusts its reviewed constant and adds no new authority.

## 5. Interactions

The policy hash changes because deadlines are part of verifier policy. A peer on the prior policy will not be treated as matching until it receives the corresponding update; the Studio retains its local verifier. The overall active-work cap and other lane limits do not change.

## 6. External surfaces

The release note explains the longer fixed timeout in plain language. No API, credentials, external messages, or operator actions change.

## 6b. Operator-surface quality

No operator surface — not applicable.

## 7. Multi-machine posture

The same verifier policy applies to every peer after its update. A stale peer is excluded by existing policy matching until then.

## 8. Rollback cost

Revert the deadline constant and its test. No persistent state or configuration needs repair.

## Conclusion

The fixed limit allows the measured healthy run to finish while preserving timeout and total-run bounds.

## Second-pass review

**Reviewer:** `/root/independent_review`

CONCUR at tree `cd367d113c4cb26163df43699c0b49c166fb6b0f`. The added assertion now follows the configured unit limit while still proving that the third rerun exceeds the remaining lane budget. The 60-minute lane bound and 120-minute overall cap remain in force; no named machine, data, credential, messaging, or money harm found.

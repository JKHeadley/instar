# Side-Effects Review — A Failing Migration Test Now Shows What the Program Printed

**Version / slug:** test-migrate-now-child-stderr
**Date:** 2026-12-19
**Author:** Echo, Small Failures (carried from #4710 per the Chief of Staff, 9d2504ae)
**Second-pass reviewer:** to be named after the non-author review
**Change class:** capability — ladder: not applicable: no config flag, the migrate --now e2e test prints the child's stderr and stdout tail when it fails

## Summary of the change

tests/e2e/migrate-defers-child-process.test.ts, the '--now runs the full migration in place' case: the three exit checks (r.error undefined, r.signal null, r.status 0) gain a message argument holding the child's stderr and the last 4,000 characters of its stdout. Two comment lines say why. The expected values are the same.

The test change is byte-for-byte #4710's, applied to current main with no conflict. #4710's branch is not touched.

## Decision-point inventory

None.

## 1. Over-block

None.

## 2. Under-block

It finds nothing by itself: it only makes the next failure readable.

## 3. Level-of-abstraction fit

The test itself.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

Test-only; no src file changes.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the e2e migrate tests and their failure output.
- **Found:** no earlier change for this case.
- **Differs:** adds diagnostics only.

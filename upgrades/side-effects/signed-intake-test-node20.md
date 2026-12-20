# Side-Effects Review — the signed history test runs on Node 20 again

**Version / slug:** `signed-intake-test-node20`
**Date:** 2026-12-20
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: one test on main failed in GitHub's Node 20 jobs because it calls a function that Node 20 does not have, while the package supports Node 20 — surface: the test makes its four promises with a small local helper
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: one test file, undone by a revert.

The package supports Node 20.12 and later. One test used `Promise.withResolvers`, which came with Node 22, so the test could not run on Node 20. It now makes the same four promises with a small helper in the file. Every assertion and their order stay.

**Evidence:** GitHub's run of main on fcac2bb6 failed in two jobs, Integration Tests and Unit Tests (node 20, shard 1/4), each with this one test and `TypeError: Promise.withResolvers is not a function` at line 83. A search of src, tests and scripts on main finds the call only in two lines of this test.

**Not run yet:** the changed test, on either Node version.

## Decision-point inventory

None added or changed.

## 1. Over-block

None.

## 2. Under-block

None. The test checks the same things, and now also on Node 20.

## 3. Level-of-abstraction fit

Only this test used the call, so the helper stays in the file.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

None. The helper returns the two parts the test uses, `promise` and `resolve`.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: a test run has no state to share between machines.

## Self-action

unbounded-self-action: none.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the test's history, `withResolvers` in src, tests and scripts on main, and the two failed job logs
- **Found:** 2026-12-20 #4850 (added the test with these calls)
- **Differs:** this is the first change to the test since it was added

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.

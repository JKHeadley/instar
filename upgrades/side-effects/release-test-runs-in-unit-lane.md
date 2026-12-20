# Side-Effects Review — the release candidate test runs in the unit lane

**Version / slug:** `release-test-runs-in-unit-lane`
**Date:** 2026-12-20
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: the test of the signed release candidate fails 2 of 9 cases on main and no lane runs it, so nobody saw it — surface: that test runs in the unit lane and its two outdated expectations describe the workflow as it is
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: one test file moved and corrected, and one line of a document, undone by a revert.

The test that checks the publishing of signed release candidates lived in `tests/release`. No lane, script or workflow runs that folder. Two later changes to the workflow were intended, and the test was not updated with them.

The file is now `tests/unit/signed-candidate-release.test.ts`, which the unit lane collects. Seven cases keep their checks. The two outdated ones now say what the workflow does:

- **Concurrency:** a candidate queues in its own group, and every push stays in the group `publish`.
- **The publish step**, the only one with the npm token, must equal the reviewed text in `tests/fixtures/signed-candidate-publish-step.sh` exactly. The test also checks that a retry asks the registry for this exact version, and does so before it publishes.

One new case shows that the checks refuse: an extra harmless command, a missing registry question, and one that comes after the publish.

**Evidence:** On main 10e28ca8, 2026-12-20, the Safe Build Updates session ran the old file: 7 cases passed and 2 failed, with and without its own change. The corrected expectations were checked against publish.yml on main 8f192083 and hold. The three refusals were tried outside a test run, and each gave its own message.

**Not run yet:** the moved file in the unit lane.

## Decision-point inventory

None in the product. The workflow is not changed.

## 1. Over-block

A change to the publish workflow that breaks one of these rules now fails the unit lane. That is the purpose. An intended change has to update the test with it, and a change to the publish step, comments included, has to update the reviewed text.

## 2. Under-block

The old case allowed exactly two commands in the publish step. The new one allows exactly the reviewed text, so any other command in that step fails, harmless or not.

This change does not stop the next test file from being placed outside every lane. That guard belongs in the verifier and follows separately.

## 3. Level-of-abstraction fit

The unit lane already reads workflow files in other tests.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

The test reads publish.yml and runs `bash -n` on its blocks. It publishes nothing and uses no network.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change. Every machine that runs the unit lane gets it from the checkout.

## Self-action

unbounded-self-action: none; none added: test only.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the history of the test and of publish.yml, and every mention of tests/release
- **Found:** 2026-12-02, #4207, which added the test outside every lane; 2026-12-09, commit 0b0221b709 (Train 2: four ready fixes (messaging delivery checks, Momentum owner-wait cards #4132, signed candidate on landing) (#4458)), which changed the concurrency group; 2026-12-11, commit 3965f5b90c (ci(publish): retry the candidate publish on outside-service errors; a retry refused as an exact duplicate counts as published (#4576)), which added the retry
- **Differs:** those changes were intended and did not touch the test; nothing told their authors that it had gone stale

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.

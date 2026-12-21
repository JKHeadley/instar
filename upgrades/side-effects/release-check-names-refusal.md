# Side-Effects Review — A Refused Release Check Names the Condition That Failed

**Version / slug:** release-check-names-refusal
**Date:** 2026-12-20
**Author:** Echo, Small Failures (on the Chief of Staff, 8a073d0a)
**Second-pass reviewer:** Ladder Operations (see below)
**Change class:** correction — corrects: observed: on 20 December a short run (#4885) met a release-only move of main and its refusal was written as the one reason seams-or-record, which covers eight conditions and was read as a lost full pass — surface: one verify log line

## Summary of the change

src/localVerify/LocalVerifyService.ts, matchesReleasePreview: before comparing trees, the release check refuses when a seam is missing or the record cannot stand for a full run. All of these were written as one reason, 'seams-or-record'. The refusal now names the first condition that fails, as one direct early return per condition (which keeps TypeScript's narrowing of the optional seams for the calls after them), in this order: seams, shortRun, borrowed, mergeTree, verifierVersion, policyHash, nodeVersion, gatingLanes. The set of records refused is unchanged: shortRun is already part of hasCompleteGreenGatingLanes, and the other seven are the same tests as before. Stage, mayPass (false) and every other field of the line are unchanged.

tests/unit/localVerify/LocalVerifyService.test.ts: the hand-off helper takes an optional change to the record; one table test drives each of the eight conditions through prepareMainBaseHandoff and checks the named reason, that no wait follows and that the hand-off returns null.

**Checked outside the suite:** the new expression, taken from the changed file and transpiled with TypeScript 5.9.3, returns the expected name for each of the eight rows and null for a record that passes. A strict TypeScript 5.9.3 semantic check of the guard lines, each followed by the two optional seam calls, is clean on main and on this change (a first draft that chose the reason in one expression lost the narrowing: TS2722 twice, caught by Ladder Operations).

## Decision-point inventory

None. The refusal and its conditions are unchanged; only the reason text written is more specific.

## 1. Over-block

None added.

## 2. Under-block

None added.

## 3. Level-of-abstraction fit

The refusal line itself, where the conditions are already evaluated.

## 4. Signal vs authority compliance

A log reason only; nothing reads it to decide.

## 5. Interactions

Readers that match the old reason 'seams-or-record' will no longer see it. In the source and tests, nothing matched it; operations counts read the stage and reason as text.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

No state or setting. Every machine writes the same line.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the Studio verify log for merge-handoff-release lines since 19 Dec
- **Found:** 29 release-check passes and one refusal at this stage (#4885 on 20 Dec, a short run)
- **Differs:** names the failed condition; the short-run rule itself is unchanged (Chief 8a073d0a)

## Second-pass review

**Reviewer:** Ladder Operations (non-author). The answer on this commit is recorded in the pull request's description.

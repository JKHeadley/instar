# Side-Effects Review — Group: a refused release check names the condition that failed

**Version / slug:** `group-release-check-names-refusal`

**Change class:** correction — corrects: observed: on 20 December a short run (#4885) met a release-only move of main and its refusal was written as the one reason seams-or-record, which covers eight conditions and was read as a lost full pass — surface: one verify log line

## What this composition holds

| Part | Record | Screen |
|---|---|---|
| src/localVerify/LocalVerifyService.ts, tests/unit/localVerify/LocalVerifyService.test.ts | release-check-names-refusal.md | the verifier service's unit tests |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; none added: a log reason.

## Signal vs authority
No authority added.

## Multi-machine posture
No state or setting.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** the Studio verify log for merge-handoff-release lines since 19 Dec
- **Found:** 29 passes and one refusal at this stage (#4885, a short run)
- **Differs:** names the failed condition and leaves the rule unchanged

## Second-pass review

**Reviewer:** Ladder Operations (non-author). The answer on this commit is recorded in the pull request's description.

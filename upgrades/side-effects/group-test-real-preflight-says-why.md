# Side-Effects Review — Group: the real preflight cleanup test says why it failed

**Version / slug:** `group-test-real-preflight-says-why`
**Date:** 2026-12-21
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: the real preflight cleanup test file lost full runs of #4864 (20 Dec) and #4920 (21 Dec) on the M5, in different cases; the #4920 case (the descendant) asserted quiescent with no message, so its record does not say which process-list read failed, even after the read repair #4877 — surface: every case in tests/integration/localVerify/realExecPreflight.test.ts names the reason (group read timed out, group unreadable, otherwise a check for a surviving group member) and the whole result when it fails
**Second-pass reviewer:** Ladder Operations (see below)

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/integration/localVerify/realExecPreflight.test.ts | test-real-preflight-says-why.md | through Turns; receipt named in the description |

## Self-action
unbounded-self-action: none.

## Multi-machine posture
machine-local BY DESIGN: a test file; every machine that runs it prints the same message.

## Rollback cost
Revert the commit.

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-21; the answer is recorded in the pull request's description.

# Side-Effects Review — Group: a head that failed on its own change is not run again, on any machine

**Version / slug:** `group-change-caused-failure-marks`

**Change class:** capability — ladder: dark: monitoring.localVerify.changeCausedMarks

## What this composition holds

| Part | Record | Screen |
|---|---|---|
| src/localVerify/changeCausedMarks.ts, LocalVerifyService.ts, localVerifyRoutes.ts, serviceSeams.ts, localVerifyWiring.ts, waitingList.ts; src/data/feature-ladders.json; src/data/awareness/local-verify-failure-marks.md; docs/specs/local-verify-change-caused-failure-mark.md with its overview and report; the three new test files | change-caused-failure-marks.md | the three new test files, the verifier service's unit tests and the local-verify route tests |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; one comment per (PR, head) at most, only on the lease holder, serialised per key, as the configured login only, and never posted twice: a post without a clear answer is recorded on disk and only a read can settle it.

## Signal vs authority
Only the agent's own account's comments count; a mark only ever blocks an exact head.

## Multi-machine posture
Marks unified on GitHub; the read cache is machine-local by design.

## Rollback cost
Switch it off, or revert the commit.

## Seen before

- **Searched:** the Small Failures attribution receipts and the verify logs for 19-20 Dec
- **Found:** #4834 and #4849 ran a full run again after the 20 Dec verifier install and failed on their recorded cause
- **Differs:** the failure is kept across verifier changes and machines

## Second-pass review

**Reviewer:** Ladder Operations (non-author). The answer on this commit is recorded in the pull request's description.

# Side-Effects Review — Group: a passkey proof's browser failure names its code and stage

**Version / slug:** `group-passkey-proof-transport-detail`

**Change class:** capability — ladder: not applicable: no config flag, a passkey proof's transport failure also records the browser driver's fixed error code and the stage reached, never the raw error text

## What this composition holds

| Part | Record | Screen |
|---|---|---|
| src/core/PasskeyColdProof.ts, tests/unit/passkey-cold-proof-transport-detail.test.ts | passkey-proof-transport-detail.md | the new test and every passkey proof test |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; none added: two report fields and a log line.

## Signal vs authority
No authority added.

## Multi-machine posture
No state or setting.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** the Studio run records for passkey test failures, and the proof's transport handling
- **Found:** 2026-12-20 #4872's cold-proof case failed as transport:Error with the browser's code lost
- **Differs:** adds the driver's fixed code and the stage, never the raw message

## Second-pass review

**Reviewer:** Ladder Operations (non-author). The answer on this commit is recorded in the pull request's description.

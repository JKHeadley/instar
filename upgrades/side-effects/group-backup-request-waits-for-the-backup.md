# Side-Effects Review — Group: a backup request waits for its backup

**Version / slug:** `group-backup-request-waits-for-the-backup`

**Change class:** correction — corrects: observed: a request for a backup answered 408 after 30 seconds while the backup went on and succeeded — surface: how long POST /backups waits before it answers, with no change to the backup itself

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| src/server/middleware.ts and tests/unit/AgentServer-outbound-timeout.test.ts | backup-request-waits-for-the-backup.md | through Turns; receipt named in the description |

## Decision points
- **Base:** main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; no new controller, loop or timer.

## Signal vs authority
No authority added.

## Multi-machine posture
Machine-local by design: each server answers for its own backup.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** the request time limits in middleware.ts and the history of POST /backups
- **Found:** the same fault in POST /updates/apply on 2026-11-21, corrected with its own entry in the same table
- **Differs:** this is the backup route; the general limit of 30 seconds stays for every route without an entry

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.

# Side-Effects Review — Group: give local verification integration groups up to 60 minutes

**Version / slug:** `group-integration-lane-sixty-minutes`

**Change class:** correction — corrects: observed: on 15 Dec 2026 the Studio stopped integration runs for pull requests 4731 and 4732 and for main at the 45-minute limit — surface: Local Verify gives integration groups up to 60 minutes to finish

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Local verification gives each integration group up to 60 minutes instead of 45, so a slow but healthy run is no longer cut off with one file left | local-verify-integration-lane-deadline.md | the member alone on main on the Mini, with its local-verify unit tests, every test that reads the Local Verify limits (including the per-peer lane-limit lifecycle test), the standing static test list and both ratchets |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** alone on main, ahead of group E when ready in time, by the Chief of Staff ruling of 15 Dec 2026, because with the integration lane back on three parts the last three completed runs on that setting hit the 45-minute limit
- **Before READY:** the member alone on main on the Mini, with its local-verify unit tests, the standing static test list and both ratchets

## Self-action
unbounded-self-action: none; none added: one fixed limit changes value; nothing new is started, retried or scheduled.

## Signal vs authority
No authority added: the limit is a hang guard, not a gate on code; the whole-run limit and every other lane limit are unchanged.

## Multi-machine posture
Each verifying machine applies the new limit after it installs the release. The limit is part of the verifier policy, so a machine on the old policy and one on the new produce different policy fingerprints, and the line re-checks earlier proofs as it already does for any policy change.

## Rollback cost
Revert the commit: integration groups again stop at 45 minutes, and slow healthy runs fail again on that deadline. Machines reinstall and revalidate against the old policy. No migration.

## Seen before

- **Searched:** the Studio verifier log for 15 Dec 2026 and the lane limits in the local-verify policy
- **Found:** 15 Dec 2026: pull request 4731 part 3 at 17:37, main part 1 at 19:54 and pull request 4732 part 2 at 20:43 all stopped at the 45-minute integration limit
- **Differs:** the first change to the integration limit; the shard planner already orders longest files first, so splitting alone did not keep every part under 45 minutes

## Second-pass review

**Reviewer:** Small Failures, Big Delays (non-author), 15 and 16 Dec 2026: CONCUR, static review of the 60-minute integration limit, the timeout and both boundary cases; then CONCUR on the correction of the per-peer lane-limit lifecycle test, which now checks the policy (integration 60 min), the doubling factor (child input integration limit = 2 x the policy, with deadlineScale 2) and totalActiveMs 240 min separately; no other test assumes a 45- or 90-minute integration limit, scaled or not.

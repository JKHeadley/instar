# Side-Effects Review — Group: the native-hook backlog test drains its parked turns instead of waiting up to 15 s

**Version / slug:** `group-native-hook-drain-counts-turns`

**Change class:** correction — corrects: observed: Local Verify run e3144a79 on main 64311b97 (17 Dec 2026 UTC), integration-3: tests/integration/native-hook-events-routes.test.ts "criterion 5b: 5,000 events posted faster than they can be stored leave at most 1,000 pending and count the overflow" failed at its 15 s wait with 18 events pending, and passed twice when re-run alone — surface: one integration test, one new test helper and its unit test

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The native-hook backlog test drains its parked turns with a new runParkedDrain helper until no callback is parked, then fails if work remains, instead of waiting up to 15 s; 100 consecutive idle callbacks throw | native-hook-drain-counts-turns.md | docs/specs/native-hook-events.md criterion 5b |

This group has one member. It names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** main 35bcb73b (release v1.3.2228 over b1d64742, #4749). Four member files are byte-identical to the member as preserved in #4748. Two changed: tests/unit/parked-drain.test.ts adds one idle-reset case after an independent review found the idle reset untested, and the member record upgrades/side-effects/native-hook-drain-counts-turns.md lists that case and its unrun status. Nothing else from #4748 is included.
- **Scope:** the three test paths tests/helpers/parkedDrain.ts, tests/integration/native-hook-events-routes.test.ts and tests/unit/parked-drain.test.ts, plus the member's release note, record and plain overview. The diagnostics member of #4748 is not part of this group.
- **Reviewers:** backlog drain: Increasing Throughput (non-author, held r1, CONCUR on r2 cfd86f3f for the original files; the revised unit test and record await its fresh review, no verdict yet); this composition: Jobs and Projects, independent non-author, held the previous revision for a missing idle-reset case; review of this revision requested, no verdict given yet.

## Self-action
unbounded-self-action: none; none added: the member changes test files only, and its drain helper throws after 100 idle callbacks in a row

## Signal vs authority
The member adds no decision authority. The drain helper runs only the test's own parked callbacks.

## Multi-machine posture
None: the member changes test files only, with no effect on any machine's running agent.

## Rollback cost
Revert the commit: the backlog test returns to its 15 s wait. No state, config or stored data changes.

## Seen before

- **Searched:** the member record: the Local Verify failure records and the backlog test's history on main
- **Found:** the backlog test's bound and accounting check (#2980, 8 Nov 2026) and its 15 s condition wait (#3001, 9 Nov 2026)
- **Differs:** the backlog test drains until no callback is parked, then fails if work remains, with no wall-clock wait

## Second-pass review

**Reviewer:** Jobs and Projects, independent non-author — reviewer of this seven-file group on 35bcb73b; held the previous revision for a missing idle-reset case; no verdict given on this revision yet. The member's code review: Increasing Throughput, non-author, CONCUR on r2 cfd86f3f for the original three test files; the revised unit test awaits its fresh review.

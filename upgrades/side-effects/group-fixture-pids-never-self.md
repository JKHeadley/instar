# Side-Effects Review — Group: test fixture process ids can never equal the test's own process, in the semaphore gate-4 test and five lock and enrollment test files

**Version / slug:** `group-fixture-pids-never-self`

**Change class:** correction — corrects: observed: on 2026-12-16 the gate-4 case of tests/unit/host-test-runner-semaphore.test.ts found no holder row in a Mini focused screen, the outcome gate 1 gives when a fixed fixture pid equals the test worker's own pid; a read of 15 test files the same day found five more whose fixed fixture pids reach a "that is my own process" check — surface: fixture process ids and failure diagnostics in six unit test files plus one shared test helper

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| The semaphore test's fixed holder ids can never be the test's own process; a gate-4 control case reproduces the own-pid outcome, and the gate-4 failure says which path was taken | semaphore-fixture-pids-never-self.md | the group screen nxFPs-fcw1-20261214 on release 238e13b2 (head 6ec93a25, tree a34d19c2): GREEN, 0 failed in unit, integration and e2e, manifest 134/19/18 all matched, named controls passed, tsc2 PASS |
| Five lock and enrollment unit test files take their fixed fixture ids from a new shared helper, so none can equal the test's own process | fixture-pids-never-self-lock-tests.md | the group screen nxFPs-fcw1-20261214 on release 238e13b2 (head 6ec93a25, tree a34d19c2): GREEN, 0 failed in unit, integration and e2e, manifest 134/19/18 all matched, named controls passed, tsc2 PASS |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** on release v1.3.2224, commit 238e13b2; the two members were squashed into 6ec93a25 (tree a34d19c2, patch identical to the two reviewed commits) and screened as one: nxFPs-fcw1-20261214 GREEN, tsc2 PASS on the squash and on the reviewed second member
- **Re-cut:** on 17 Dec 2026 the composition was re-applied unchanged onto main 271ffa7b (release v1.3.2226; its sole parent a6729491 is the #4745 squash, tree d882b155, parent 1af84d0e; the release changes only the package version and moves the hooks release note). Before this note and the removal of the expired group trace, the raw change against the base was the same 15 paths, modes and blobs as in a6729491..8fda6749; the 7 test and helper files are unchanged. The screen base stays 238e13b2. The second-pass verdict below was given on main 1af84d0e and is kept as given; it does not cover this re-cut.
- **Records edit:** two records-only commits on the screened squash change only three files under upgrades/side-effects: the second-pass reviewer lines, one wording fix in the semaphore member (86 counts lines that use a fixed id, not distinct ids), and dated Seen before Found lines in both members
- **Split:** none: the second member was cut on the first, so the two land together in one group
- **Reviewers:** semaphore fixture ids: Increasing Throughput (non-author, CONCUR on 6b821fb8); lock and enrollment fixture ids: Increasing Throughput (non-author, CONCUR on c14dfb40); the composition: Jobs and Projects, independent non-author, static review

## Self-action
unbounded-self-action: none; none added: both members change test files and one test helper only

## Signal vs authority
Neither member adds decision authority. The gate-4 failure message adds a diagnostic signal only.

## Multi-machine posture
None: both members change test files only, with no effect on any machine's running agent.

## Rollback cost
Revert the commit: the six test files return to their fixed fixture ids and the helper is removed. No state, config or stored data changes.

## Seen before

- **Searched:** the two member records: the semaphore gate-4 red in the Mini focused screen and the read of 15 test files for fixed fixture pids
- **Found:** the gate-4 red seen once on 2026-12-16 with the worker pid not recorded, and five files whose fixed pids reach an own-process check
- **Differs:** every fixed holder pid now goes through fixturePid, intentional own-process uses keep process.pid, and a gate-4 control case reproduces the own-pid outcome deterministically

## Second-pass review

**Reviewer:** Jobs and Projects, independent non-author — CONCUR on the static fixture PID composition on main 1af84d0e. All seven test and helper files match the reviewed stack and the squash screened on 238e13b2. I verified the member records and found no dependency on #4743.

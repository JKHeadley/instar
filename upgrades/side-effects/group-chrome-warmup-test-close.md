# Side-Effects Review — Group: a browser test no longer leaves Chrome running when its launch times out

**Version / slug:** `group-chrome-warmup-test-close`

**Change class:** correction — corrects: observed: PR #3861 run on the Studio (tree 0abc76a4, head 9f32002e over 35bcb73b, 18 Dec 2026 16:53:14Z): the plain warm-up test in tests/integration/chrome-cdp-relogin-browser.test.ts failed with chrome-launch-timeout in browser.open, and at run end the leftover reaper killed 7 headless Chrome processes aged 1109 to 1174 s with their profile under the run's temp folder (Ladder Operations 52e0d1ea, 1496902c) — surface: one integration test file and one new unit test

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The relogin browser's plain warm-up test closes its browser in finally; a new unit test proves close() after a timed-out launch stops the spawned process | chrome-warmup-test-close.md | No timeout, browser coverage, isolation or product change; the new test starts no real browser |

This group has one member. It names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** main 7ebf6d92 (release v1.3.2237). The edited test file is unchanged on main since #4561 (2f4c5575).
- **Scope:** tests/integration/chrome-cdp-relogin-browser.test.ts, tests/unit/chrome-cdp-relogin-failed-launch-close.test.ts (new), and the member's release note, record and plain overview.
- **Test edits:** in the edited file, one test's open() and its still-open refusal move inside try with close() in finally; no assertion changed, and the rest of the test runs after close() as before.
- **Reviewers:** member: Small Failures (non-author), CONCUR 74339ec1; this composition: Jobs and Projects, independent non-author, CONCUR 7e176e29 on r4 (static review only, no run credit).

## Self-action
unbounded-self-action: none; none added: the member changes test files only. The new test's pid poll is bounded (250 tries of 20 ms) and adds no retry or loop elsewhere.

## Signal vs authority
The member adds no decision authority.

## Multi-machine posture
None: test files only, with no effect on any machine's running agent.

## Rollback cost
Revert the commit: the warm-up test again leaves its Chrome running after a failed launch. No state, config or stored data changes.

## Seen before

- **Searched:** the member record: leftover-Chrome and cleanup records and the test file's history
- **Found:** #4468 (fc367888) gave real-Chrome test files one shared lock; #4561 (2f4c5575) mocked the keychain for every test Chrome; none found for a test leaving its Chrome running after a failed launch
- **Differs:** the lane lock assumed each file's Chrome ends with the file; this closes the one path in this file where it did not

## Second-pass review

**Reviewer:** Jobs and Projects, independent non-author, reviewer of this one-member group on 7ebf6d92; CONCUR 7e176e29 on r4 f9640588, static review only, no run credit. The member's code review: Small Failures, non-author, CONCUR 74339ec1 on r1 b10d8f2e, standing through r3 (wording and reviewer-line changes only).

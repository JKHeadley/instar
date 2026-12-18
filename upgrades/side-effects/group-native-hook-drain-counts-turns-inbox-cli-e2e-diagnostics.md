# Side-Effects Review — Group: the native-hook backlog test drains its parked turns instead of waiting up to 15 s, and the feedback inbox and CLI e2e tests report inbox counts and error categories or the command's exit status, error category and elapsed time on a miss

**Version / slug:** `group-native-hook-drain-counts-turns-inbox-cli-e2e-diagnostics`

**Change class:** correction — corrects: observed: Local Verify run e3144a79 on main 64311b97 (17 Dec 2026 UTC), integration-3: tests/integration/native-hook-events-routes.test.ts "criterion 5b: 5,000 events posted faster than they can be stored leave at most 1,000 pending and count the overflow" failed at its 15 s wait with 18 events pending, and passed twice when re-run alone; PR #4739 run 78fd02f3 on head 4b9b1a92 over 64311b97 (16 Dec 2026) failed in e2e-1: feedback-factory-drain-lifecycle (setup's 30 s inbox wait ended at drained 0 of 6, the first test then read 0) and feedback-triage-lifecycle (the same wait threw in setup; the cause text was withheld from the summary and no cause file was kept), and cli-unknown-command (status 1 with empty output after 5130 ms against a 5000 ms spawn limit) (Chief c414b4a3, d3a5f02b) — surface: one integration test, one new test helper and its unit test; three e2e test files, one test helper and its unit test

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| The native-hook backlog test drains its parked turns with a new runParkedDrain helper until no callback is parked, then fails if work remains, instead of waiting up to 15 s; 100 consecutive idle callbacks throw | native-hook-drain-counts-turns.md | the group screen nxG2c-fcw1-20261214 on the committed teardown and timing group 153b9d1b (head 4cf9b9f0, tree bf1aaebd): GREEN, 0 failed in unit, integration and e2e, manifest 111/7/6 all matched, tsc2 PASS |
| The feedback inbox drain and CLI unknown-command e2e tests report inbox counts and error categories or the command's exit status, error category and elapsed time on a miss, through a new summarizeInboxStatus helper and a spawn outcome line, with no change to wait limits, retries or assertion conditions | inbox-cli-e2e-diagnostics.md | the group screen nxG2c-fcw1-20261214 on the committed teardown and timing group 153b9d1b (head 4cf9b9f0, tree bf1aaebd): GREEN, 0 failed in unit, integration and e2e, manifest 111/7/6 all matched, tsc2 PASS |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** on the committed teardown and timing group 153b9d1b (tree f5e54c4e), on release v1.3.2224 238e13b2; this group was screened on that exact commit (nxG2c-fcw1-20261214, GREEN, tsc2 PASS) and its patch is identical to the one reviewed
- **Records edit:** the only change to member content is in the diagnostics member record and its plain overview: the Seen before history now names #4088 and #4115 as the deadline-wait changes, with #4612 covering the separate execute lifecycle, and scopes the CLI none-found line, as Jobs and Projects asked; no code or test change
- **Reviewers:** backlog drain: Increasing Throughput (non-author, held r1, CONCUR on r2 cfd86f3f; its two wording notes applied after in fabc69b0, a test comment and two record lines); diagnostics: Increasing Throughput (non-author, held r1, CONCUR on r2 01bc718c); the composition: Jobs and Projects, independent non-author, static review

## Self-action
unbounded-self-action: none; none added: both members change test files only

## Signal vs authority
Neither member adds decision authority. The drain helper runs only the test's own parked callbacks. The diagnostics member adds diagnostic context without changing pass criteria; its factory fixture also gains typed settings and a corrected snapshot label.

## Multi-machine posture
None: both members change test files only, with no effect on any machine's running agent.

## Rollback cost
Revert the commit: the backlog test returns to its 15 s wait and the three e2e tests to their previous failure messages. No state, config or stored data changes.

## Seen before

- **Searched:** the two member records: the Local Verify failure records and the backlog test's history on main, and the inbox drain and CLI spawn failures
- **Found:** the backlog test's bound and accounting check (#2980, 8 Nov 2026) and its 15 s condition wait (#3001, 9 Nov 2026); the inbox drain wait failures on 27 Nov 2026 and 28 Nov 2026, the triage deadline wait in #4088 (1804072c, 28 Nov 2026) and the factory drain deadline wait in #4115 (deca6a13, 29 Nov 2026), with #4612 (6c03b98f, 12 Dec 2026) covering the separate execute lifecycle, and #4735 on 16 Dec 2026; for the CLI test, none found among earlier cases in the retained failure history
- **Differs:** the backlog test drains until no callback is parked, then fails if work remains, with no wall-clock wait; the e2e tests change nothing about waiting or pass criteria but report counts, error categories, exit status and elapsed time on a miss

## Second-pass review

**Reviewer:** Jobs and Projects, independent non-author — CONCUR on the static G2 composition bf1aaebd on committed T 153b9d1b. All 14 paths are byte-identical to the reviewed G2 patch on 7e56a335, with stable patch ID 483aa662. I ran no tests.

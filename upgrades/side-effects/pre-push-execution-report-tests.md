# Side-Effects Review — What happens when a failed test report is incomplete or repeats a file

**Version / slug:** pre-push-execution-report-tests
**Change class:** no-behaviour-change — Two regression cases exercise the existing pre-push smoke runner with a synthetic report.
**Side effects:** upgrades/side-effects/pre-push-execution-report-tests.md covers tests/unit/scripts/pre-push-direct.test.ts and records only.
**Second-pass reviewer:** One Decision Card

## Seen before

Searched: pre-push-direct-tests.md, pre-push-import-scan-tests.md, pre-push-direct.test.ts and scripts/pre-push-smoke.mjs on 60deea50.
Found: 2026-12-13, Group 24 covered missing reports and reports with no failures. Group 33 covered malformed discovery output.
Differs: These cases exercise the first execution report after discovery succeeds. They catch an unearned retry and a repeated retry argument.

## Decision points

A failed test run can leave an incomplete report. One new test checks that the push still fails even when a retry would have succeeded. The other checks that two entries for the same failed file cause one retry of that file alone. The retry result decides whether the push can continue.

The fixture starts the real smoke script with private stand-ins for Git and the test runner. The tests check every call and exit code. A missing closing brace leaves the original exit code of 7. A repeated failed row produces one retry with exit code 3. The passing file stays out of that retry.

The default fixture still writes one result per file. Only these two cases opt into the new report shapes. The assertions depend on command arguments and warning text, so a future intentional change to either may require updating the fixture.

## Signal vs authority

The script retains its existing decision and retry rules. No hook, selector, installed file or product behavior changes.

## Self-action

unbounded-self-action: n/a. Only synthetic commands run inside the existing private test fixture. No external action or additional retry is triggered.

## Multi-machine posture

Each case uses a fresh temporary checkout. No shared machine state or network is required.

## Rollback cost

Revert the test and its records. There is no state to migrate.

## Coverage inventory

Carried: all twelve existing cases, including discovery errors and retries with a passing or failing exit. The existing awareness text remains accurate.
Added: two execution report cases using the current selector.
Owed: the former #3957 selector and reconciliation of actual versus planned test counts are outside this test-only change. No claim that #3957 is retired.

## Second-pass review

**Reviewer:** One Decision Card, 13 Dec 2026 16:59 PT: CONCUR on the two pre-push regression cases (tests/unit/scripts/pre-push-direct.test.ts only, 60deea50..188e69ca): the fixture can now write a report cut before its closing brace, or one that repeats a failed file's row. A cut report keeps the first exit (7), says it is preserving the original failure, and runs no retry (two invocations). A duplicated failed row retries that file once, and only that file, with the retry's exit (3) as the result. No script, hook or docs/audits change.

<!-- bump: patch -->

## What Changed

Local Verify can give a failed test file that reaches a pull request's change three solo re-runs when every one of its failed tests is on a reviewed list, `tests/flaky-list.json`. An entry names the test, its first error line, an owner, and dates no more than 14 days apart. It also lists the source files the test exercises, and a change to any of them gets no rescue. The list is read from main as it was before the change, so a pull request cannot add its own entry. Setup and teardown (hook) failures are never rescued. Every three-pass re-run, including those on main evidence, must now also reproduce the original test set and to-do count and finish without a signal. A rescue is shown on the pull request's check record with the entry's owner and dates. A file that qualified but got no attempt is logged as `flaky-rescue-not-attempted` and counted. The list ships empty.

## What to Tell Your User

Nothing changes for you unless your agent tests its own pull requests with Local Verify. If it does, a test listed as known-flaky in your repository's reviewed flaky-test list can now get a second chance when it fails on a pull request. That works only for an owned entry that hasn't expired, and only when the pull request doesn't touch the code the test checks. The list starts empty.

## Summary of New Capabilities

- A reviewed, time-limited list of known flaky tests that Local Verify accepts as evidence for a solo re-run.
- Stricter three-pass re-runs: same test set, same to-do count, no signal.
- A count of rescues that were possible but not attempted.

## Evidence

Tests: `tests/unit/localVerify/flakyList.test.ts` covers the list's parsing, line normalising and matching on both sides of each rule. New cases in `tests/unit/localVerify/orchestrator.test.ts` cover a rescue end to end and a list only in the pull request's head. They also cover a stacked run that reads the pinned main, a base that is not main, an edited subject file, a different error line, an expired entry, a malformed list, a not-attempted rescue, and a solo run with a changed test set.

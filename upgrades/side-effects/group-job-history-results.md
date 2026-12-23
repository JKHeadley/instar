# Side-Effects Review — Group: Saved job results

**Version / slug:** `group-job-history-results`

**Change class:** correction — corrects: observed: 23 interrupted jobs were recorded as successes before the exit fix and the two scheduler tests checked only current state — surface: the existing completion tests also read each saved run from disk

## Summary of the change

Harm. Seven interrupted jobs in the first sample had a saved result of success. A wider check found 23 between December 21 at 18:09 and December 22 at 12:19 Pacific.
Smallest change. No setting checks the saved result. Reopen the history in two existing scheduler tests and check the record for the session that just ended.
Left out. The fix shipped in #4962. This adds no runtime changes, retries, new test jobs or historical edits.

## Composition

Two tests in tests/unit/JobScheduler.test.ts open a fresh JobRunHistory on the temporary project after notifyJobComplete returns. See upgrades/side-effects/job-history-results.eli16.md.

## Decision-point inventory

The scheduler already chooses a result for each session. The tests check the public history query for that session after completion.

## 1. Over-block

Each test starts one health check in an isolated project with missed runs suppressed. Only runs for that job are counted. Timestamps, error wording and unrelated jobs can change freely.

## 1b. Simplest robust route

Reuse the two existing completion cases. Keep.
Open a fresh reader with compaction disabled to check what persisted. Keep.
Add a job, a live process, a wait or a new scheduler rule. Cut.

## 2. Under-block

These tests start with the session status. The separate pane cleanup tests cover how an exit sets that status. This does not assess how much of the task finished.

## 3. Level-of-abstraction fit

The public query reads saved runs without making the test depend on the storage format.

## 4. Signal and authority

Under docs/signal-vs-authority.md this is a test signal. It gives no permission to run or retry a job.

## 4b. Judgment-point check

The two outcomes follow directly from the session states in the fixtures.

## 5. Interactions

The existing scheduler writes the result. The fresh reader skips compaction and reads only the isolated fixture.

## 6. External surfaces

No user interface, service, API or notification changes.

## 7. Multi-machine posture

Each test uses its own local temporary directory. No peer or shared filesystem is required.

## 8. Rollback cost

Revert the test change. No data or installation changes are needed.

## Conclusion

Tier 1. The assertions protect the existing behavior without adding a production decision.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The assertions add no action or retry.

## Evidence pointers

The Studio run history joined to the exit log by session name showed 23 false successes. A subsequent interrupted job at 14:44 Pacific on December 22 recorded failure with the fix installed.

## Related work

Change #4962 corrects how the monitor classifies an interrupted job. Its cleanup test checks the session state. This change checks the next step in JobScheduler.

## Seen before

- **Searched:** JobScheduler.test.ts, dead-job-pane-cleanup.test.ts and JobRunHistory.ts on 003fec91.
- **Found:** The normal completion and failed session cases checked the latest job state. The declared skip case reads the active history.
- **Differs:** Both completion cases open an independent reader and check the saved result against the session name.

## Second-pass review

**Reviewer:** Independent scheduler reviewer (jobs_review)

I concur with the Tier 1 test-only correction under Rules 48 and 70. Section 1b is the simplest robust route under Rule 116. Keep both completion cases, keep the fresh reader with compaction disabled, and cut extra jobs, processes, waits and scheduler changes. The scheduler keys history by `session.name` and writes synchronously. The isolated reader verifies both saved outcomes without adding timing dependencies (Rules 26, 33 and 35). Separate tests cover exit classification. Trust and coherence are guiding values. I agree with the updated advisory’s zero findings and independently reviewed the excluded group artifact. I ran no tests.

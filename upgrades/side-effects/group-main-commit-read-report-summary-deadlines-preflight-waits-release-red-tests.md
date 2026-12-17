# Side-Effects Review — Group: a transient error on a new main head's first commit read is retried once, a red run keeps a bounded summary of oversize reports, fixed test deadlines are counted, two release-red tests are adjusted, and the security preflight test waits on events

**Version / slug:** `group-main-commit-read-report-summary-deadlines-preflight-waits-release-red-tests`

**Change class:** correction — corrects: observed: release 1.3.2222 started a full check after the first commit lookup returned no usable metadata (16 Dec 2026); red Local Verify runs kept no readable report over the raw-report size limits; #4727 failed twice and #4732 once on fixed real-time deadlines in tests, one of them in the security preflight routes test; release 1.3.2222's full check failed on a unit timeout in the Tailscale recipe test and an unhandled snapshotSaved worker timeout, while a resume heartbeat count failure passed both isolated reruns — surface: the main-head commit read in Local Verify, oversize lane reports of red runs, fixed real-time deadlines in tests, and the security preflight routes test waits, and two release-red tests

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| When the first commit read for a new main head fails with an identified transient connection or gateway error, Local Verify retries it at most once while the observation is current and time remains in the original budget; an empty or malformed result still falls back to the full check | main-commit-read.md | the members as one union on the Mini on release 1.3.2222, with the changed tests, the importers of the changed Local Verify source files, the fixed-wait ratchet and the standing static list |
| A red Local Verify run keeps a bounded summary of failed and slow test files in place of a raw lane report that is over the size limits, when enough of the total report space remains | oversize-report-summary.md | the members as one union on the Mini on release 1.3.2222, with the changed tests, the importers of the changed Local Verify source files, the fixed-wait ratchet and the standing static list |
| Tests count fixed real-time deadlines against a baseline as an advisory, and when a file-level cause is withheld, a red run's message points to the matching causes file if it was retained, within the same total report space limit | fixed-deadline-advisory-and-causes-pointer.md | the members as one union on the Mini on release 1.3.2222, with the changed tests, the importers of the changed Local Verify source files, the fixed-wait ratchet and the standing static list |
| The security preflight routes test waits on its own events instead of the 1 s default wait | security-preflight-event-waits.md | the members as one union on the Mini on release 1.3.2222, with the changed tests, the importers of the changed Local Verify source files, the fixed-wait ratchet and the standing static list |
| Two tests change: the Tailscale recipe test warms its fixture only when the test timeout is finite and at least the 120 s unit default, under a fixed cap, and keeps the precedence read and both assertions; the resume heartbeat test checks cancellation at settlement and still proves a complete scan and cache reuse; neither change fixes the separate snapshotSaved worker timeout | release-red-tailscale-heartbeat-tests.md | the members as one union on the Mini on release 1.3.2222, with the changed tests, the importers of the changed Local Verify source files, the fixed-wait ratchet and the standing static list |

Each member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** composed on 64311b97 from reviewed heads with no overlapping paths between member sets; the metadata read fix, the oversize/deadline stack and the lease recheck were focused-screened on 64311b97 (receipts mrd1, dla1, g11a); the preflight waits member was focused-screened on its own base 8e38d2a7, and its six paths did not change between that base and 64311b97; the group before this one (#4738) touched LocalVerifyService.ts, orchestrator.ts and their unit tests, which the composed screen covers
- **Stacked members:** the fixed-deadline advisory is stacked on the oversize summary in one reviewed head (55102455) and was screened as one head; both keep their own records
- **Fixed-deadline count:** the stack changes the fixed-wait ratchet test and adds a fixed-deadline baseline; the count only reports in this group and fails no run, and the composition reviewer read that change explicitly
- **Release-red tests:** two outcomes were fatal in the 1.3.2222 full check, a unit timeout in the Tailscale recipe test and an unhandled snapshotSaved worker timeout, while the resume heartbeat count failure passed both isolated reruns; two tests change: the Tailscale fixture warm-up runs only when the test timeout is finite and at least 120 s, under a fixed 76 s cap, and keeps the timed read, and the heartbeat test checks cancellation at settlement and still proves a complete scan and cache reuse; neither change fixes the snapshotSaved worker timeout; it was focused-screened on 64311b97 under the default config (18 of 18) and the push config (18 of 18) at 5ca749b6, and the member head adds only comments and records over that; this does not guarantee against recurrence
- **Reviewers:** metadata read: Small Failures (non-author); oversize summary, fixed-deadline advisory and preflight waits and release-red tests: Increasing Throughput (non-author), each in its member record; the composition: Jobs and Projects (independent non-author of every member), static review, concurred on 16 Dec 2026 and ran no tests

## Self-action
unbounded-self-action: none; none added: the commit read retries only an identified transient error, at most once while the observation is current and time remains, the summary replaces a skip note with bounded file names, the deadline count is advisory in tests, and the preflight test waits on its own events

## Signal vs authority
No authority added: an empty, malformed or non-transient commit read still falls back to the full check, a summary never marks a run green, the deadline count never fails a run by itself, and the preflight test change touches tests only.

## Multi-machine posture
Each machine gets the changes with its next update. The commit read and summaries run on the machine that runs Local Verify; the deadline count and preflight waits affect tests only.

## Rollback cost
Revert the commit: a transient error on the first commit read again goes straight to a full check, oversize reports again leave only a skip note, fixed deadlines are no longer counted, and the preflight test again waits on the 1 s default. Reverting removes the conditional Tailscale fixture warm-up and restores the heartbeat test's unconditional full-scan count even when the lookup was cancelled.

## Seen before

- **Searched:** each member record, Local Verify's main-head read and release credit, the oversize report path, the fixed-wait ratchet and its baseline, the security preflight routes test, plus the main history of the touched files
- **Found:** 16 Dec 2026: release 1.3.2222 credit declined with commit-info-unavailable and a 46-minute full run followed; red runs on 15 Dec kept only one-line skip notes for oversize reports; #4727 and #4732 failed on fixed real-time deadlines
- **Differs:** each change is in its own member: the commit read retries one identified transient error within its budget (the cause of the 1.3.2222 lookup failure is unknown), the summary keeps failed and slow file names when total space remains, the deadline count is an advisory with a baseline, and the preflight test uses event waits

## Second-pass review

**Reviewer:** Jobs and Projects, independent non-author — CONCUR on the static g74 composition delta for code fa088ae9. All five added files match d4e5e33c without overlap. I verified 18 of 18 under each configuration at 5ca749b6 and confirmed only comments and records changed afterward in that member. I ran no tests on the union.

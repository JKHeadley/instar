# Side-Effects Review — Group: Missed scheduled runs

**Version / slug:** `group-missed-run-check`

**Change class:** correction — corrects: observed: a job due at 09:30 ran as missed after a restart at 06:18 although its last run was the one due the evening before — surface: after a server start the scheduler runs a job as missed only when a scheduled time passed since its last run

## Summary of the change

Harm. After a restart, jobs ran as missed although no scheduled time had passed. On the Studio this was 183 of 206 such runs in the 14 days to December 23. The last three days had seven, four of them model runs, and one sent an extra report.
Smallest change. No setting covers this, because catchUpPolicy is read only after a machine takeover. Add one condition to the existing check: a scheduled time must have passed since the last run.
Left out. The 1.5 limit stays, so a job that is only a little late still waits for its next time, as before. The rule for jobs that never ran and catchUpPolicy also stay as they are.

## Composition

One condition in JobScheduler.checkMissedJobs and three cases in job-scheduler-edge.test.ts. The overview is in upgrades/side-effects/missed-run-check.eli16.md.

## Decision-point inventory

The startup check for missed jobs stays the only place that decides this. It now needs both the existing lateness limit and a scheduled time that passed.

## 1. Over-block

A job whose scheduled time passed while the server was off still runs, once the lateness limit is reached as before. If a schedule was edited while the server was off, the check uses the new schedule. A time that existed only in the old schedule then no longer counts as missed.

## 1b. Simplest robust route

Ask the job's own timer for the first scheduled time after the last run. Keep.
Keep the 1.5 limit, so a restart shortly after a due time behaves as today. Keep.
Work out the longest gap in each schedule, or give jobs a new setting. Cut.

## 2. Under-block

The 1.5 limit still depends on the time of day for uneven schedules. A job due at 09:30 and 17:30 that missed 09:30 is not caught up at 10:18, because the next two runs are then 16 hours apart. That was so before this change and stays so. A job that never ran follows its separate rule, which this change does not touch. A run that started but failed counts as the last run, as before.

## 3. Level-of-abstraction fit

The scheduler already holds the timer for every job, and the timer already calculates scheduled times in the right time zone.

## 4. Signal and authority

Under docs/signal-vs-authority.md this is a fixed scheduling rule. It starts nothing new and can only prevent a run.

## 4b. Judgment-point check

No judgment is involved. A scheduled time either lies between the last run and now or it does not.

## 5. Interactions

The catch-up after a machine takeover works from the same list of missed jobs. Jobs that missed nothing no longer enter it, so they neither run nor ask for a decision there. Regular timers, retries and the queue are unchanged.

## 6. External surfaces

No route, message, setting or stored format changes. Fewer runs appear with the trigger "missed".

## 7. Multi-machine posture

Machine-local BY DESIGN. Each scheduler checks the jobs it is allowed to run at its own start.

## 8. Rollback cost

Revert this patch and install normally. No stored data changes.

## Conclusion

Tier 1. A small, reversible correction that can only reduce the number of runs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change removes runs the scheduler started by itself. It adds no action, loop or retry.

## Evidence pointers

Job history on the Studio for December 9 to 23, compared with the schedules in force on December 23: 183 of 206 missed runs had no scheduled time between the previous run and the start. About 148 of them belonged to jobs planned for a single day, the last on December 14. The reported case is a job due at 09:30 and 17:30 that ran at 06:18.

## Related work

The rule for jobs that never ran was corrected earlier in the same function and has its own tests. #4892 changes how gate results reach a job session in the same file and does not touch this function.

## Seen before

- **Searched:** JobScheduler and its missed-job, never-run, takeover catch-up and queue tests on 003fec91.
- **Found:** The gap between the next two runs was the only measure of lateness for a job that had run before. No test covered a schedule with uneven gaps.
- **Differs:** The check now also needs a scheduled time that passed since the last run.

## Second-pass review

**Reviewer:** Ladder Operations (echo-ladder-operations)

PASS on the whole patch, checkMissedJobs and its callers. The change can only remove entries from the list of missed jobs. A job without a passed time no longer gets a run or a question after a takeover, which is right. Asking only the new schedule after an edit is acceptable. On the reviewer's advice the due time is looked up only after the 1.5 limit is met, so an unreadable last run is skipped as before. The reviewer ran no tests and did not check the count.

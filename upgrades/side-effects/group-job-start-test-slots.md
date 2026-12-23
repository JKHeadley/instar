- **Harm:** on 2026-12-23 one change lost its full test run, about 20 minutes, to this test: "no run row appeared", three tests together. The test's own notes name two earlier cases with the same picture, on 27 and 29 November.
- **Smallest change:** two numbers in the test's own settings: 10 job slots instead of 2, and 10 sessions instead of 2.
- **Left out on purpose:** any product code, a longer wait, switching off the built-in jobs, and a retry.

# The job start test has room for its own job

**Version / slug:** `group-job-start-test-slots`

**Change class:** correction — corrects: observed: on 2026-12-23 job-launch-lifecycle failed with no run row, because two built-in jobs held both job slots of the test agent for the full 90 seconds — surface: the test tests/e2e/job-launch-lifecycle.test.ts

## Summary of the change

Tier 1, tests only. In tests/e2e/job-launch-lifecycle.test.ts the throwaway agent gets `maxParallelJobs: 10` and `maxSessions: 10`, both 2 before. One comment says why, and one older comment no longer names the number two. No file under src changes.

## Decision-point inventory

None. No gate, block or approval is added, changed or removed.

## What is known and what is not

Known: the test's server came up on a five-minute mark. Two built-in jobs, health-check and commitment-detection, started at 01:05:03 and held both job slots. The trigger answered "queued", and the test's job got no slot within its 90 seconds. The server logged both sessions as past their one-minute limit "but actively working".

**Not explained: why these two sessions stayed open.** The test's stand-in program ends built-in jobs at once, and its log shows that neither reached its two-minute wait. The higher numbers do not answer this question.

Suspect, not proven: #4987 landed 40 minutes before the failed run and was part of the tested main. It turned the session checks that do not freeze the server on for every agent. Before that, a tmux check that failed counted as "session ended" on an agent like this one. Since then an unclear tmux answer keeps the session. Answers that stay unclear would keep a job slot taken and would also read as "actively working". Against it: #4987 and #4988 passed their full runs with that code, and 60 stand-in jobs started in a private tmux were all gone after four seconds.

Real jobs show no sign of it. On the server that runs our own jobs, 636 jobs started as sessions since 20 December, and 632 have a recorded end.

It is taken up again if a real job session stays open like this, or if this test fails again with ten slots.

## 1. Over-block

None.

## 2. Under-block

If ten job sessions stay open at once, the test's job waits in line as before. At most six built-in jobs that need a slot start in the same minute. The number of job slots at which a job is queued is not checked by this test, before or after.

## 3. Level-of-abstraction fit

The shortage is in the test's own settings, so it is removed there. A longer wait would keep the test dependent on when other jobs end.

## 4. Signal vs authority compliance

Nothing changes under docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

More built-in jobs may start at once in this throwaway agent. Each gets the stand-in program, which ends at once. The last test in the file, a refused trigger under memory pressure, does not depend on free slots.

## 6. External surfaces

None.

## 7. Multi-machine posture

Test code runs on whichever machine tests the change. No state is kept.

## 8. Rollback cost

Revert the commit. No data is involved.

## Class-Closure Declaration

unbounded-self-action: n/a. No loop, attempt or schedule is added.

## Related work

The two earlier repairs of this test made the stand-in end built-in jobs at once and let the test accept the answer "queued". Both leave the test's job waiting for a slot.

## Seen before

- **Searched:** the history and the notes of tests/e2e/job-launch-lifecycle.test.ts, and the test log since 29 November
- **Found:** two cases of the same picture on 27 and 29 November, when the stand-in kept built-in jobs open for two minutes. Failures on 5, 6 and 12 December carry no message that names a cause
- **Differs:** the earlier repair shortens the built-in jobs. This one removes the shortage they caused

## Evidence pointers

The server output of the failed run names both built-in sessions. The changed file runs in the independent screen. The failure needs a start on a five-minute mark and two sessions that stay open, so a passing run shows only that the change does no harm.

## Constitutional review

One completed run on this record raised four points.

- Why exactly ten: a job that runs as a script takes no slot. Of the 18 built-in jobs that do take one, at most six start in the same minute of any day, counted from their schedules on the base commit. Ten leaves room for those six and the test's own job.
- An unexplained cause after two earlier repairs, and a postponed investigation: the open question is recorded above and tracked as an own commitment with a date. The repair does not claim to answer it.
- The proof: the failure needs two sessions that stay open for a reason we do not know, so it was not reproduced. The slot rule itself is plain in the code: a job is queued only when the number of running job sessions reaches the limit.

## Second-pass review

**Reviewer:** Operations

PASS, independent source review. No assertion depends on two slots or sessions. The trigger accepts either "queued" or "triggered" and still requires the actual launch, its arguments and the version. The refusal test requires memory pressure and checks the guard job by its own name. The record clearly leaves the open sessions unexplained and names #4987 as a hypothesis with evidence against it. The reviewer did not run the test; the screen was still pending. The constitutional section and the count of six built-in jobs were added after this review.

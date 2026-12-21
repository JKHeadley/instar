# Ordinary job launches keep their order side effects

**Change class:** capability — ladder: entry: scheduler.jobModeInstructions

This record is added to the job-mode instructions change after its first full run failed. It covers one correction in `src/scheduler/JobScheduler.ts`.

- **What was wrong.** Every launch went through the asynchronous job-mode preparation, also for jobs that never use job mode. The run-history row, the pending state and the release of the in-flight marker were then written a few steps later than before. A job that completed at once had its result overwritten with "pending", and a second trigger was skipped as already running.
- **What changes.** The preparation runs only for a job that selects job mode. An ordinary job, and a job whose tool list is refused, launches in the same order as before this feature.
- **Over-block and under-block.** A job that is really running is still skipped, two triggers at once still start one session, and a job-mode job still starts once while it is being prepared.
- **Fallback.** Errors in the preparation, synchronous or not, are still reported, and the job then launches with its full instructions.
- **Known limit.** The test for a re-read job body depends on the launch settling within one step of the session appearing. Main has the same margin. The test is unchanged.
- **Multi-machine posture.** Machine-local: each machine's scheduler launches its own jobs.
- **Rollback.** Revert the change. No setting, migration or stored format is involved.

## Seen before

- **Searched:** 2026-12-20, the earlier failed run of this same change, and the notes of its first diagnosis.
- **Found:** 2026-12-19, the same cause was diagnosed after 13 unit failures and one integration failure, and this correction was written. The version that ran next did not contain it.
- **Differs:** this version contains that correction. Its code is unchanged; two comments were added that say where a preparation error is reported.

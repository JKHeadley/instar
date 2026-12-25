# Two scheduled jobs report what they really did: side effects

**Change class:** correction — corrects: observed: on 2026-12-23 a report (507ebac2) showed 239 of 239 runs of the memory export saying there was nothing to export, although 34 entries had been written — surface: src/commands/init.ts

Tier 1. Runtime file: src/commands/init.ts and src/core/PostUpdateMigrator.ts. Test file: tests/unit/job-script-reports.test.ts.

- **Harm removed.** The scheduled memory export said "no entities to export" in 239 of 239 runs on one agent, although 34 entries had been written. The job that refreshes the project map always said only "done", also when it had failed. Whoever read the record of the jobs learned the opposite of the truth or nothing.
- **Smallest change.** Both scripts hand the answer of the server on unchanged and print the real numbers. The map script reads its access key the same way as the export script, also when the settings hold only a placeholder. When the server refuses, the job ends as failed. Agents that already exist get the new scripts only where the old one stands there unchanged.
- **Left out on purpose.** What the two jobs do, when they run and whether they are switched on. A script that an owner has edited is not touched. A third job with a wrong sentence, the retry of feedback, is a change of its own because its cause is another one.
- **Over-block and under-block.** None. A job that really failed is now shown as failed; before, it looked fine.
- **Failure.** If the answer cannot be read, the job ends as failed instead of printing a wrong sentence. A job that finds no access key anywhere is refused by the server and also ends as failed, openly. The next run comes as planned.
- **Does the server wait?** No. One small script runs as before.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine repairs its own list of jobs at the update, with its own port.
- **External surfaces.** The record of the two jobs shows true sentences. A failed run now counts as failed, so the usual notice about a job that keeps failing can come for them.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the history of the shipped jobs, the step of the updater that repairs them, and open changes that touch both files.
- **Found:** one shipped script was replaced today in the same way, only if it was unchanged. That step is widened here to a small list of checksums.
- **Differs:** no new step and no second way of updating jobs.

## Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Was the failure really reproduced?** Yes. The verification lines say so: without the repair the tests run the old scripts in the shell and fail, joined with main. The reader reads the code and runs no tests; the runs are separate.

## Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: the scripts run in the shell and use no model.

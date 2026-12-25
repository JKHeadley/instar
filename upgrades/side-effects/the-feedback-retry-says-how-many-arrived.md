# The feedback retry says how many reports arrived: side effects

**Change class:** correction — corrects: observed: two reports (8406d550, 389ebd00) showed failed feedback retries announced as forwarded — surface: src/commands/init.ts

Tier 1. Runtime file: src/commands/init.ts and src/core/PostUpdateMigrator.ts. Test file: tests/unit/job-script-reports.test.ts.

- **Harm removed.** The job that sends stored feedback again counted what it had tried and called it "forwarded". Two reports show failed tries that were announced as arrived. The owner and the agent then believe that a report reached the maintainers although it is still lying there.
- **Smallest change.** The sentence names both numbers: how many arrived and how many were tried. A refusal of the server ends the job as failed. Existing agents get the script only where the old one stands there unchanged.
- **Left out on purpose.** The sending itself, its limits and its times. The server already reports both numbers.
- **Over-block and under-block.** None.
- **Failure.** If the answer cannot be read, the job ends as failed. The stored reports stay and are tried again.
- **Does the server wait?** No. One small script runs as before.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine retries its own stored feedback and repairs its own list of jobs, as before.
- **External surfaces.** The sentence of the job is longer and true. A refusal of the server now counts as a failed run.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the history of this job, the code that retries, and open changes that touch both files.
- **Found:** the log of the server already names both numbers. Only the job used the wrong one.
- **Differs:** the updater list made for two other jobs gets one more entry; nothing else is added.

## Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Do all existing agents get it?** All whose script is the shipped one. A script that differs has been edited by its owner, and the updater never overwrites such a one. That is the rule of this step for all shipped scripts.
- **Was the failure really reproduced?** Yes. The verification lines say so: the tests run the old script in the shell and fail, joined with the change it stands on. The reader reads the code and runs no tests.

## Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: the script runs in the shell and uses no model.

# Keep routine investigations in the case record: side effects

**Change class:** correction — corrects: observed: a recurring problem could prompt an approval request for a local report — surface: investigation records and project questions

Tier 1. Runtime file: src/monitoring/CorrectionLoopDriver.ts, src/core/PostUpdateMigrator.ts and the correction-analyzer and failure-callout-investigator jobs. Test file: CorrectionLoopDriver.test.ts, failure-callout-job.test.ts, defaults-on-codex-continuation-and-corrections.test.ts, PostUpdateMigrator-preferencesDashboardTab.test.ts and failure-callout-process-lifecycle.test.ts.

- **Harm removed.** A recurring problem could ask someone to approve an internal report. The investigator also wrote routine updates into conversations.
- **Smallest change.** Keep the action and project without requesting approval. Record progress in the case and give the repair owner the closing instruction.
- **Left out on purpose.** Existing projects keep their text and any outstanding question. A project can still appear as stale after seven days.
- **Over-block and under-block.** An unexpected silence could leave a person unsure whether work continues. Direct questions still get an immediate answer.
- **Failure.** A stalled attempt records missing evidence in the case. The repair stays open.
- **Does the server wait?** The investigator still stops after three attempts. The two-week instruction belongs to the repair owner and adds no timer.
- **Layer and authority.** Only the handling of local findings changes. The existing feedback setting and route checks remain in force. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each installation refreshes the managed job files. A separate user job stays untouched. The updater replaces the stock routing sentence only where it is unchanged.
- **External surfaces.** A new local finding remains a project without a request for approval. The job records progress only in the case.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: with the first installation carrying this change

## Seen before

- **Searched:** the project tracker, the correction driver, the weekly analysis job, the investigator and the guide updater.
- **Who calls it:** the weekly analysis route and the scheduled investigation job.
- **Reused:** existing project flags, case records, repair commitments and the built-in job installer.
- **Not used:** a second sender or another record of delivery would duplicate the work of the repair owner.

## Constitution check

One completed run on 28 December 2026 checked 113 standards and raised three points.

- The existing three-attempt limit remains. The investigator records an unresolved result in the case. The repair owner can still follow up through the commitment.
- Existing projects keep their text and outstanding questions. This change only affects new findings. Rewriting old project records could change a decision already under review.
- The release checklist in quietcase/owed-after-install.txt assigns Codex Builder Two the check of new approval requests and investigator messages after installation. It records counts only.

## Framework generality

Keeping an internal record requires no decision from the person who reported the problem.

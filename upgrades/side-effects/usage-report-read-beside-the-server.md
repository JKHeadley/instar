# Pages and apps no longer wait while the usage report is being worked out: side effects

**Change class:** correction — corrects: observed: on 30 December 2026 a server with a long history of model calls stood still again and again, up to a few seconds each time, because it added up the whole history itself whenever somebody asked for the usage report — surface: every answer of the server in that moment

Tier 1. Runtime file: src/monitoring/FeatureMetricsLedger.ts, src/monitoring/SqliteRead.worker.ts, src/monitoring/MaturationLadderService.ts, src/server/AgentServer.ts, src/server/routes.ts. Test file: tests/e2e/metrics-features-lifecycle.test.ts, tests/unit/FeatureMetricsLedger.test.ts, tests/unit/MaturationLadderService.test.ts.

- **Harm removed.** Whoever writes, opens a page or taps can wait a few seconds: on 30 December 2026 a server with a long history of model calls stood still again and again, up to a few seconds each time, because it added up the whole history itself whenever somebody asked for the usage report.
- **Smallest change.** The queries of the usage report go to the kind of helper beside the server that already reads the token and usage ledgers. Whoever asks for the same period in the same moment shares one answer.
- **Left out on purpose.** The numbers, the stored records, their keeping time and the form of the answers stay as they were. No finished report is kept for later, so nobody gets an old one.
- **Over-block and under-block.** One helper answers one question after the other, so a report over another period waits until the one before it is finished, as before. The percentile query takes longer than the old one; that time is spent in the helper.
- **Failure.** If the helper cannot start, breaks off or cannot read, the server works the report out itself as before and can stand still for that time. A helper that runs on for ever without an answer would hold the report, and the regular check that uses it, until the next start of the server; that has never been seen. The one known cause would be a disk that does not answer, and there the old way stopped the whole server instead of one report.
- **Does the server wait?** A question waits only for reports that were asked for before it. The regular check asks for its periods one after the other and waits for each answer, so questions do not pile up.
- **Layer and authority.** No permission is touched. The same callers get the same numbers. See docs/signal-vs-authority.md.
- **Multi-machine posture.** machine-local BY DESIGN: the records of the model calls lie on the computer that made them, and only that computer can add them up. The joined views keep asking each computer for its finished report. This change sends nothing.
- **External surfaces.** Who sees it: whoever uses the agent while a usage report is worked out. The report shows the same numbers; the rest of the agent goes on answering meanwhile.
- **Rollback.** Revert the commit. Nothing is stored, and no setting changes.
- LIVE: on with the installation. Afterwards the waits for these queries are counted again in the record of slow calls over the same hours.

## Seen before

On 30 December 2026 a server with a long history of model calls stood still again and again, up to a few seconds each time, because it added up the whole history itself whenever somebody asked for the usage report.

## Constitution check

The check was run once, on 1 January 2027 at 07:16 Pacific, and it completed: 113 standards, four remarks.

A helper that never answers: kept, and the paper names it. The helper only reads, and it gives up by itself when the database stays locked for five seconds. The one known cause would be a disk that does not answer. In the old way the same disk stopped the whole server; now it holds the report and the regular check that uses it. The token and usage ledgers have used the same helper without such a case.

One report after the other: kept. Before this change the reports were also worked out one after the other, and everything else waited with them. Now only a report waits for a report, and equal questions share one answer.

The old way when the helper fails: kept. It is the behaviour of today and is used only when the helper gives no answer. Without it the report and the regular check would have no numbers on a computer where the helper cannot start.

Proof on a running server: the paper now says plainly that it is not known yet whether the pauses are gone. They are counted after the installation over the same hours, and nobody is told before that they are gone.

## Framework generality

All three places that ask for this report are covered: the page with the costs, the summary of the small first decisions, and the regular check of how far features have come.

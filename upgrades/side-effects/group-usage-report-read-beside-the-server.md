- **Harm:** Whoever writes, opens a page or taps can wait a few seconds: on 30 December 2026 a server with a long history of model calls stood still again and again, up to a few seconds each time, because it added up the whole history itself whenever somebody asked for the usage report.
- **Smallest change:** The queries of the usage report go to the kind of helper beside the server that already reads the token and usage ledgers. Whoever asks for the same period in the same moment shares one answer.
- **Left out on purpose:** The numbers, the stored records, their keeping time and the form of the answers stay as they were. No finished report is kept for later, so nobody gets an old one.

# Side-Effects Review — Group: pages and apps no longer wait while the usage report is being worked out

**Version / slug:** `group-usage-report-read-beside-the-server`

**Change class:** correction — corrects: observed: on 30 December 2026 a server with a long history of model calls stood still again and again, up to a few seconds each time, because it added up the whole history itself whenever somebody asked for the usage report — surface: every answer of the server in that moment

## Summary of the change

The queries of the usage report go to the kind of helper beside the server that already reads the token and usage ledgers. Whoever asks for the same period in the same moment shares one answer.

## Composition

The single member is upgrades/side-effects/usage-report-read-beside-the-server.md, with its plain record upgrades/side-effects/usage-report-read-beside-the-server.eli16.md and its release fragment upgrades/next/usage-report-read-beside-the-server.md.

## Decision-point inventory

- If the helper cannot start, breaks off or cannot read, the server works the report out itself as before and can stand still for that time. A helper that runs on for ever without an answer would hold the report, and the regular check that uses it, until the next start of the server; that has never been seen. The one known cause would be a disk that does not answer, and there the old way stopped the whole server instead of one report.
- One helper answers one question after the other, so a report over another period waits until the one before it is finished, as before. The percentile query takes longer than the old one; that time is spent in the helper.

## 1. Over-block

None: nothing is refused.

## 2. Under-block

If the helper cannot start, breaks off or cannot read, the server works the report out itself as before and can stand still for that time. A helper that runs on for ever without an answer would hold the report, and the regular check that uses it, until the next start of the server; that has never been seen. The one known cause would be a disk that does not answer, and there the old way stopped the whole server instead of one report.

## 3. Level-of-abstraction fit

Simplest sound route: In the ledger that owns these records. It opens the helper and closes it with itself.

## Framework generality

All three places that ask for this report are covered: the page with the costs, the summary of the small first decisions, and the regular check of how far features have come.

## 4. Signal and authority

No permission is touched. The same callers get the same numbers. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. The report adds up what was recorded.

## 5. Interactions

The helper reads all queries of one report in one reading of the database, so the totals and their parts belong together even while new calls are written. The token and usage ledgers use the same helper program and get the same consistency; their queues stay separate.

## 6. External surfaces

Who sees it: whoever uses the agent while a usage report is worked out. The report shows the same numbers; the rest of the agent goes on answering meanwhile.

## 7. Multi-machine posture

machine-local BY DESIGN: the records of the model calls lie on the computer that made them, and only that computer can add them up. The joined views keep asking each computer for its finished report. This change sends nothing.

## 8. Rollback cost

Revert the commit. Nothing is stored, and no setting changes.

## Conclusion

The code is ready to be released. Whether the pauses are gone is not known yet: it is counted on a running server after the installation, and nobody is told before that they are gone. One new case asks for both reports through the running server. On the old source it fails on its comparison, because the server adds the report up itself; with the change it passes. Three more new cases cannot run without the change, because the function they call, or the answer that comes later, is new; they prove nothing about the fault. With the change they compare the report of the helper with the report of the old way value by value, and cover a helper that fails. In a trial with a very long invented history the helper handed over one row of times for each feature, and the server stopped only for a few milliseconds.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. These three places were the only callers of the report. The function that had loaded every single time into memory for the percentiles is gone.

## Evidence pointers

tests/e2e/metrics-features-lifecycle.test.ts, tests/unit/FeatureMetricsLedger.test.ts, tests/unit/MaturationLadderService.test.ts. One new case asks for both reports through the running server. On the old source it fails on its comparison, because the server adds the report up itself; with the change it passes. Three more new cases cannot run without the change, because the function they call, or the answer that comes later, is new; they prove nothing about the fault. With the change they compare the report of the helper with the report of the old way value by value, and cover a helper that fails. In a trial with a very long invented history the helper handed over one row of times for each feature, and the server stopped only for a few milliseconds.

## Seen before

On 30 December 2026 a server with a long history of model calls stood still again and again, up to a few seconds each time, because it added up the whole history itself whenever somebody asked for the usage report.

## Constitution check

The check was run once, on 1 January 2027 at 07:16 Pacific, and it completed: 113 standards, four remarks.

A helper that never answers: kept, and the paper names it. The helper only reads, and it gives up by itself when the database stays locked for five seconds. The one known cause would be a disk that does not answer. In the old way the same disk stopped the whole server; now it holds the report and the regular check that uses it. The token and usage ledgers have used the same helper without such a case.

One report after the other: kept. Before this change the reports were also worked out one after the other, and everything else waited with them. Now only a report waits for a report, and equal questions share one answer.

The old way when the helper fails: kept. It is the behaviour of today and is used only when the helper gives no answer. Without it the report and the regular check would have no numbers on a computer where the helper cannot start.

Proof on a running server: the paper now says plainly that it is not known yet whether the pauses are gone. They are counted after the installation over the same hours, and nobody is told before that they are gone.

## Second-pass review

**Reviewer:** Token Pacing (non-author)

**Verdict:** PASS on the code, 30 December 2026.

The reviewer read the whole change and compared it with its base. The rounding of the percentiles in the database is the same arithmetic as before, and a feature without a measured time still gives zero. Both ways, the helper beside the server and the old way, use the same query texts. The named value for the start of the period takes the place of exactly one question mark in each query. No other place used the function that was taken out.

Afterwards one assertion was added to a test: the helper hands over one row of times for each feature. The source lines stayed the same, and they are the same on this base. The reviewer ran no tests.

The reading of the code does not replace the test runs, which are listed on their own.

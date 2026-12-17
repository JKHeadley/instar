# A too-big test report now leaves a small summary behind (plain-English overview)

**Change class:** correction — corrects: observed: a red Local Verify run keeps no raw lane report over 8 MiB (RAW_REPORT_MAX_BYTES) or past the 24 MiB total, and leaves only a one-line 'over … bytes' or 'total would pass' skip note, so the run's failed and slow files are unreadable from that report (the Chief proposed a bounded summary on 16 Dec 2026, after main 528066cf) — surface: the raw-report keeping step of a red Local Verify run

When a test run fails, the system keeps the test reports so someone can see what went wrong. Reports that are too big get skipped, which left nothing to read. Now a skipped report leaves a small summary instead: which files failed, which were slow, and the totals. The summary holds no error messages or test names, and it stays within the same space limit.

## Seen before

- **Searched:** "raw report", "keepRawReports", "oversize" and "over 8 MiB" in the failure-evidence history and recent red runs (16 Dec 2026).
- **Found:** 6f8ed9c89e (5 Dec 2026) made the kept reports exact and counted their real length; #4679 (13 Dec 2026) masked private failure text in the failure summary. No earlier change kept anything in place of a report that was too large.
- **Differs:** a report too large to keep now leaves a small summary of its failed files and counts instead of nothing.

<!-- bump: patch -->
## What Changed

When a local verification run fails, it keeps the test runner's raw reports for diagnosis, but it skips any report over 8 MB, or any that would push the total past 24 MB, and leaves only a one-line note. Now a skipped report gets a small summary file in its place, at most 64 KB. The summary lists the failed files first, then the slowest files, plus totals. It is built from the counts and times the run already read, so the large file is never read again. It holds no test names, messages or failure text, and only the test file paths the run itself assigned to that report.

## What to Tell Your User

Nothing changes for users. When a large test report could not be kept, the failed run now still shows which files failed and which were slow.

## Summary of New Capabilities

None for agents. A failed run's kept report folder may hold a `<report>.summary.json`, and its `raw-reports-kept` log line may carry `summarized` and `summariesDropped`.

## Evidence

tests/unit/localVerify/oversizeReportSummary.test.ts covers:
- failed files before slow files, with counts only;
- unsafe paths left out and counted;
- malformed counts;
- the byte cap at the largest lists;
- the summary kept in place of an oversize report without a second read, counted in the total;
- the old note when no summary is held;
- the hold limit.

The existing raw-report tests are unchanged.

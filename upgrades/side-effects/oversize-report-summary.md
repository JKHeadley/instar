# Side-Effects Review — Bounded summary in place of an oversize raw lane report

**Version / slug:** `oversize-report-summary`
**Date:** `2026-12-16`
**Author:** `echo (Small Failures builder session on the Studio)`
**Second-pass reviewer:** `Increasing Throughput (non-author; independent review of r1-r3, CONCUR on r3 a286f26f)`

**Change class:** correction — corrects: observed: a red Local Verify run keeps no raw lane report over 8 MiB (RAW_REPORT_MAX_BYTES) or past the 24 MiB total, and leaves only a one-line 'over … bytes' or 'total would pass' skip note, so the run's failed and slow files are unreadable from that report (the Chief proposed a bounded summary on 16 Dec 2026, after main 528066cf) — surface: the raw-report keeping step of a red Local Verify run

## Summary of the change

1. **src/localVerify/failureEvidence.ts.**
   - summarizeOversizeReport(report) builds a summary from a ParsedLaneReport: totals; failed files first (counts, fileLevelFailure, whole-ms time; at most 200); then the 20 slowest files (topFileTimings); and omitted counts with `truncated`.
   - A path is kept only when it is EXACTLY one of the files the run assigned to that report AND it passes the shape and mask checks. The assigned files are the lane's inventory for a lane report, and the one file of a solo re-run, and only when the inventory assigned that file to the lane (a first report can name an extra failed path, and its own solo report must not make it trusted). The shape and mask checks: under tests/, at most 200 characters, no control character, no '..', unchanged by the credential masks. Report text alone never makes a path trusted.
   - A withheld path is counted once in omitted.unsafePaths, before either list is built, so it can neither appear in nor vanish from the slowest list uncounted.
   - The final line, measured with its real `truncated` value and its newline and re-measured after every cut, is at most 65,536 bytes. Slow entries leave before failed ones.
   - FailureEvidence.noteReport(path, report) holds at most 64 summaries by file name; reportSummaries() returns them with a dropped count.
   - keepRawReports takes an optional summaries map. When a report is skipped as 'over' and a summary is held, it writes `<name>.summary.json` (0600, write-once), counts its bytes in the 24 MiB total, and marks the skip note "(bounded summary kept)". A summary write fault is caught: the note says "(bounded summary could not be written)", the summary's bytes are still counted (a failed write may leave part of it), and the loop goes on to the later reports. Every other path is unchanged.
2. **src/localVerify/orchestrator.ts.** One guarded noteReport call after each lane report and each isolation re-run report is parsed. It goes through the same try/catch fault logger as captureFailures, so it can never change a verdict. The held summaries are passed to keepRawReports, and the log line gains `summarized` and `summariesDropped` when they are non-zero.
3. **tests/unit/localVerify/oversizeReportSummary.test.ts (new).** 13 cases, including:
   - an unassigned tests/ path holding a private-looking value;
   - a solo re-run keeping only its file;
   - a withheld path counted once, both failed-timed and passing-timed;
   - both sides of 65,536 bytes;
   - a summary write fault followed by a retained raw report;
   - an exact fit to the total and one byte over.
4. **tests/unit/localVerify/orchestrator.test.ts.** Two cases. (b) A lane report names an extra failed path outside the inventory, and its solo re-run report repeats it: no summary contains it, its solo summary counts it once, and the assigned file's summaries still name it. Verdict and reasons equal the baseline. (a) a red run whose lane reports are too large keeps summaries naming the failed file (no message text), and the verdict and reasons equal the same run without the size limit.

**The one way this could do harm, and why it does not:** private text in a kept file. The summary holds no names, messages or failure text, only counts, whole milliseconds and repository test paths that pass the path rule and the credential masks unchanged. It is written only into the private kept checkout of a red run, like the raw reports.

**Cost on every run:** one pass over each parsed report's file map, plus a sort for the 20 slowest. That is the same work topFileTimings already does for green lanes. No file is read again.

**Proportion:** Tier 1. 2 source files, 1 new test file, 1 test file with one added case.

## Decision-point inventory
None. Diagnostic only; nothing reads it to decide a verdict.

## 1. Over-block
None.

## 2. Under-block
None.

## 3. Level-of-abstraction fit
It sits beside the existing raw-report keeper and FailureEvidence and uses topFileTimings.

## 4. Signal vs authority compliance
Signal only.

## 4b. Judgment-point check (Judgment Within Floors standard)
None.

## 5. Interactions
The bytes count in the same 24 MiB total, so the cap holds. Only an oversize skip produces a summary.

## 6. External surfaces
None. Private kept checkout only.

## 6b. Operator-surface quality (Operator-Surface Quality standard)
None.

## 7. Multi-machine posture (Cross-Machine Coherence)
None. Per-run local files.

## 8. Rollback cost
Revert. Kept folders from earlier runs are unaffected.

## Migration parity
None. No installed files or config.

## Tests and thresholds
No threshold, limit or verdict change. RAW_REPORT_MAX_BYTES and RAW_REPORTS_TOTAL_BYTES are unchanged.

## Unverified, stated plainly
- The unit tests have not run yet. Authors do not run the test runner on the Studio, so they need a booked run.
- It has not been seen on a real oversize report.
- The byte-cap trim is reachable. At the longest paths and largest counts, 200 failed and 20 slow entries come to about 69,000 bytes against a 65,536-byte cap (worked out by hand, not run). The boundary case exercises it.
- narrow-typecheck on the 3 files: 0 errors, 0 in their imports.

## Seen before
- **Searched:** git history of src/localVerify/failureEvidence.ts; this session's work ledger.
- **Found:** 2026-12-05, 6f8ed9c8 kept raw report bytes exact and counted their real length. 2026-12-13, 33eff130 and 505b7dae added and masked the private failure evidence. Earlier, a change that read a whole oversized line on the main thread was refused, so this one never reads the oversize file.
- **Differs:** this keeps a bounded summary for a report the existing limits leave out. The limits themselves are untouched.

## Conclusion
A small diagnostic that keeps failed and slow files readable when a report is too big to keep.

## Second-pass review
Increasing Throughput's static review of r1 (e69ea98d) held it on three points:
1. path binding;
2. the byte boundary (the size check assumed truncated:true, one byte shorter than false);
3. a summary write fault stopping the later reports.
r2 addresses all three. Throughput's r2 re-review held only on the solo path's provenance (an extra failed path from the first report trusted through its own solo report); r3 intersects it with the lane inventory. Throughput gave CONCUR on r3 f3f7c21e (a286f26f): all prior holds resolved, the solo allowlist intersects the exact lane inventory and defaults to empty, rerun selection and verdict unchanged. Turns focused screen ovs1: GREEN-FOCUSED, 1659 ran (unit 1635, integration 14, e2e 10), tsc-mini2 PASS.

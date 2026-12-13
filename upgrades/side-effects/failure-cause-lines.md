# Side-Effects Review — failures that name their own cause

**Version / slug:** `failure-cause-lines`

**Change class:** correction — corrects: observed: on 12 Dec 2026 Studio main checks, feedback-execute-lifecycle and job-launch-lifecycle were recorded as "file-level failure (status failed, no message from the reporter): 7 passed" with no cause, and three more first-pass failures (native-capture-receiver archive empty, phase4 coordination 'triggered', branch-manager ENOENT mid-copy) had only inferred causes — surface: LocalVerifyUnhandledErrorsReporter, laneReport.fileLevelFallbackMessage, and three test failure messages

## Summary of the change

- `src/localVerify/unhandledErrorsReporter.ts`: the lane reporter already receives the file results and the unhandled errors. After writing the errors file exactly as before, it writes one bounded cause per red file with no failed test to a separate causes file (`<errors file>.causes.json`): a suite or hook error first, then an unhandled error vitest tied to the file, and only then the placeholder 'no error on the file or any suite'. At most 10 entries and causes up to 240 characters, first line only. A path over 300 characters is left out, never cut, and the file then records `complete: false`. It is written in a try block. A new reader, `readFileCauses`, maps them by root-relative path and returns whether the list is complete; a missing causes file reads as unknown.
- `src/localVerify/laneReport.ts`: `fileLevelFallbackMessage` takes an optional cause. With a cause, the message ends `; cause: ...`. With the reporter's complete answer naming no cause for the file, it ends `; lane reporter checked suite/hook errors and unhandled errors for this file: none found`. A file missing from an incomplete list is treated as unknown, so its message is unchanged. With no reporter output, it is exactly as before.
- `src/localVerify/orchestrator.ts`: reads the causes file next to the errors file and passes the causes to `parseVitestJson` for a lane run that had the reporter.
- Tests (diagnostics only, nothing fixed): native-capture-receiver adds the native file's size, receipt match and archive state to the final accept's failure; phase4 coordination adds the claims each machine held and the clock time to the 'skipped' assertion; branch-manager wraps the fixture copy and says which side failed and which fixture parts were present.
- Unit tests: 7 new cases across laneReport and the reporter.

Harm prevented: an unexplained first-pass failure costs a main check its clean reference, and without a cause it can only be guessed at. The Chief's order (15:03): one line each in the failure messages so the next occurrence names its cause, no blind fixes.

## Decision points
- **Forensics only:** no verdict, retry decision or count reads `fileCauses`. The errors file is byte-for-byte what it was before this change, in every run.
- **Bounded, no new private content:** causes are the first line of a test error, capped at 240 characters and 10 entries. Failure messages already carry test errors and stacks. Paths are made root-relative where the reporter gives them absolute.
- **Other readers:** the causes live in their own file, so `readUnhandledErrors` and `readTaskUpdateTimeouts` (with its 16 KiB limit) read exactly what they read today. A unit test saturates the causes (20 red files, 1,500-character paths) and checks the errors file still reads as a worker RPC timeout.
- **Stacked on snapshot-saved-retry:** both change `unhandledErrorsReporter.ts` (that car changes `readTaskUpdateTimeouts`). This tree contains that car's change, so it lands after it.
- **Verifier version:** the reporter and orchestrator are verifier roots, so this rides a verifier batch.

## Self-action
unbounded-self-action: closed. No new action; a bounded write into an existing file.

## Signal vs authority
No change: the new field is never read as authority.

## Multi-machine posture
Same on every verify machine. An older peer ignores the new field.

## Rollback cost
Revert the commit. The extra field in an errors file is ignored by older readers.

## Throughput HOLD answered (12 Dec 2026, 15:13 PT)

Increasing Throughput held tree 298b7431 on two points, both fixed:
1. **Diagnostics could disable the worker-RPC retry:** causes were written into the errors file, whose reader `readTaskUpdateTimeouts` refuses anything over 16 KiB. Long file paths could push an eligible snapshotSaved report over it and change the retry decision. The causes now go to a separate causes file, the errors file is unchanged, and paths are bounded too. A test covers saturation.
2. **Placeholder masked a real cause:** a red file with no suite error got the placeholder first, and first-wins then hid a later unhandled error for the same file. Now a real cause always wins, and the placeholder is added only for files with none.

## Throughput second HOLD answered (12 Dec 2026, 15:17 PT)

Increasing Throughput held tree 132835eb: path truncation made long paths collide on one key (the saturation test would have failed), and a cut path could never match the real file. Over-limit paths are now left out instead of cut. The causes file records whether anything was left out, and a file missing from an incomplete list is unknown, not 'none found'. The saturation test now uses ten long paths plus twelve distinct valid ones, and asserts the first ten valid ones are kept with `complete: false`.

## Seen before

Searched: fileLevelFallbackMessage | file-level failure | unhandledErrorsReporter | archive is empty | branch-manager ENOENT (local-verify source and history, this week's main-check logs)
Found: fileLevelFallbackMessage itself (added so a silent red file at least records its status and test counts), and the graph-framing-error-split car from today (one lumped error split into named codes)
Differs: the fallback message records only what the JSON report carries, which for a hook or unhandled error is nothing. This change reads the reporter's own view of the same run, which has the cause. The test-side lines follow the same rule as the framing split: name the cause, fix nothing blind.

## Second-pass review

**Reviewer:** Increasing Throughput, an independent session that wrote none of this change, 12 Dec 2026 15:18 PT: CONCUR on exact tree c5302da8 (after HOLDs on 298b7431 and 132835eb, answered above).

> Paths over the limit are omitted, the distinct valid keys exercise the entry cap, and missing entries in an incomplete sidecar leave the original message intact. Real attributed errors beat the placeholder, and the diagnostic sidecar cannot enlarge the shared timeout report. Diff check clean; source review only.

# Plain-English overview: test-file timing details

Local Verify runs the unit, integration and end-to-end test lanes that decide whether a code change is ready to merge. It already receives a duration for each test file from Vitest, but its saved run log records only totals for the whole lane. That makes it hard to tell which files consume the most time when a run takes half an hour or longer.

This change adds a small timing summary to the existing run log after a complete lane passes. It lists at most the twenty slowest test files, with each duration in milliseconds. The paths are relative test paths; absolute machine paths and malformed paths are excluded. The summary contains no test names, output, credentials or source contents.

Each run folder also gets exactly one resource snapshot. For a normal full run, it measures host CPU busy time across the first 30 seconds after a test lane starts, records free space on the verify volume, and records memory used by the verifier process itself. If a run ends before that window, CPU is marked unknown rather than guessed. Host swap, agent-server memory and live session count are also recorded as unknown: the verifier does not have those facts in-process, and obtaining them with a broad process or system probe could slow the run.

These summaries are diagnostic only. They do not decide whether a lane passes, change which tests run, alter worker counts, or select a machine. Failed and incomplete lanes do not produce a success summary. Lanes that combine results from another machine are skipped because the current report cannot identify which host measured each file. If the logging change causes trouble, reverting the code removes it without a data migration; older run logs stay readable.

The purpose is to identify the largest time costs before proposing a performance change. A later optimization still needs a measured comparison on the same code and machine conditions. This change itself does not promise that tests will run faster.

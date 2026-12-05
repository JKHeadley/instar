<!-- bump: patch -->
## What Changed

Degradation reports are now cleaned at one point before they reach any place they are kept or sent (CMT-2507). About 400 call sites built a report reason from raw error text, and a failed child process's error message repeats its whole command line, which for an LLM CLI call is the prompt. That text went unchanged to the console, the list behind `GET /health/degradations`, `degradations.json`, the remediation queue and Remediator, the self-healer, and the feedback report filed upstream.

- New pure function `scrubReportText` (`src/monitoring/scrubReportText.ts`), called once at the top of `DegradationReporter.report()` (after the ignore check, before storage-error naming) and once in `reportStructured()`. It cuts everything from the first command-failure marker (Node's "Command failed:" and its fixed exit forms, plus the execa forms "Command failed with ENOENT:", "Command was killed with SIGTERM (…):", "Command timed out after N milliseconds:", with one to three spaces or no-break spaces between words) or stack-frame line, keeps only fixed phrases from the cut part (exit code/status, signal, errno and `SQLITE_*` codes, `NODE_MODULE_VERSION n`, "timed out after N ms", `auth: <kind>`, the turn-limit subtype, an error-class label, fixed OS storage phrases), runs `scrubForStore` over the rest, and caps a reason at 300 characters, cutting the free-text head first. A fixed form the caller wrote before the marker ("Command failed (exit code 1)", "(cli-exit)") stays as written. Every pattern is bounded (linear time); hostile inputs are pinned under 50 ms in tests.
- Primary, fallback and impact get the same cleaning with a 1000-character cap; the feature name is untouched.
- The structured path cleans `reason.full`, `reason.redacted` and a carried `legacy` payload; a restart-queue file from an older build is cleaned on replay; the reporter's own error logs are cleaned.
- Ordinary short reasons are unchanged byte for byte; cleaning is idempotent.
- `GET /health/degradations` gains `scrubbed`: per feature, how many reports were cleaned and why. Counts only. The route body is now built by `DegradationReporter.degradationsResponse()` (same shape plus the new field).
- New ratchet `tests/unit/report-reason-raw-error-ratchet.test.ts` + `scripts/report-reason-raw-error-scan.mjs` + frozen baseline (388 sites). Regenerate after fixing sites: `node scripts/report-reason-raw-error-scan.mjs --write-baseline`, then lower `MAX_BASELINE`.
- Reports already stored or sent are not changed.

## What to Tell Your User

The agent’s degradation reports now cut recognized command lines and stack traces and redact credentials before filing. The corrected held-reply report also keeps the conversation identifier private. Reports still include facts such as an exit code or a storage error. Free text that does not match the cleaner’s supported formats may still appear.

## Summary of New Capabilities

- Degradation reports are cleaned of command lines, stack traces and credentials before the reporter logs, stores, alerts, or files them.
- `GET /health/degradations` shows per feature how many reports needed cleaning, so leaking call sites are visible.

## Evidence

- Unit: `tests/unit/report-choke-point.test.ts` (markers in prompt, stderr, cause and stack absent from console, in-memory list, degradations.json, feedback title/description/context, alert text, Remediator, restart queue, structured path and its replay, old queue file replay, self-healer, reporter error logs; fixed-class retention both directions; byte-for-byte ordinary reasons; storage naming and errorCode still match; counts; route wiring).
- Unit: `tests/unit/report-reason-raw-error-ratchet.test.ts`.
- Unit (supertest, binds a loopback listener): `tests/unit/health-degradations-scrubbed-route.test.ts` (GET /health/degradations returns the `scrubbed` block).
- Timing: `tests/unit/report-choke-point.test.ts` "linear time on hostile input" (13 hostile inputs, each under 50 ms).
- Updated: `tests/unit/degradation-reporter.test.ts` (bearer token now asserted redacted in `reason.full`).
- Side effects: `upgrades/side-effects/report-choke-point.md`.

- Mini focused verification passed 242 tests on tree `a59d5bda`, including the landed verifier’s measurement order and the held-reply privacy case.

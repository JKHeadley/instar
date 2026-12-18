# Side-Effects Review — Report clues when the feedback inbox drain or the CLI test misses

**Version / slug:** `inbox-cli-e2e-diagnostics`
**Date:** `2026-12-16`
**Author:** `echo (Small Failures builder session on the Studio)`
**Second-pass reviewer:** `Increasing Throughput (non-author; held r1 c06d5de3 in f6dcdb0d; CONCUR on r2 01bc718c in 0fe703e8 for the original five files). The 18 Dec revision (items 4, 5 and 6 below) awaits a fresh non-author review on its exact tree; no verdict yet.`

**Change class:** correction — corrects: observed: PR #4739 run 78fd02f3 on head 4b9b1a92 over 64311b97 (16 Dec 2026) failed in e2e-1: feedback-factory-drain-lifecycle (setup's 30 s inbox wait ended at drained 0 of 6, the first test then read 0) and feedback-triage-lifecycle (the same wait threw in setup; the cause text was withheld from the summary and no cause file was kept), and cli-unknown-command (status 1 with empty output after 5130 ms against a 5000 ms spawn limit) (Chief c414b4a3, d3a5f02b) — surface: three e2e test files, two test helpers and their unit tests

## Summary of the change
Diagnostics only. No timing, retry, end-to-end predicate or product change. The feedback tests report inbox counts and error categories when available. The CLI test reports exit status, signal, error category, elapsed time and output sizes. These clues may not establish a cause.
1. **tests/helpers/inboxDrainDiagnostics.ts** (new). summarizeInboxStatus(body, httpStatus?) returns one line: the route status, running, the counts drained/duplicates/quarantined/errors/ticks (non-negative safe integers, else 'unknown'), whether a tick was seen, and lastError as a fixed category. inboxErrorCategory maps the drainer's error text to http-<status>-<operation> (list, put, fetchContent, delete only), one of an exact set of network and undici codes (ECONNREFUSED, ECONNRESET, ETIMEDOUT, EPIPE, ENOTFOUND, EHOSTUNREACH, EADDRNOTAVAIL, UND_ERR_CONNECT_TIMEOUT, UND_ERR_HEADERS_TIMEOUT, UND_ERR_BODY_TIMEOUT, UND_ERR_SOCKET, UND_ERR_CLOSED, UND_ERR_ABORTED), the fixed undici-other for any other UND_ERR_ text, fetch-failed, aborted, none or other. No upper-case token passes through unless it is in that set. It never copies raw error text, URLs, paths or report content.
2. **tests/e2e/feedback-factory-drain-lifecycle.test.ts.** The setup loop is byte-identical to main. The first test's existing assertion expect(inbox.body.drained).toBe(6) now carries summarizeInboxStatus(inbox.body, inbox.status) as its message. The config fixture is now fully typed: users [], sessions.projectName/projectDir/tmuxPath/completionPatterns, scheduler.quotaThresholds, monitoring quotaTracking/memoryMonitoring/healthCheckIntervalMs, updates.autoApply. The backup trigger is 'feedback-failover' (the production label) instead of 'feedback-failover-e2e', which is not a member of the trigger type.
3. **tests/e2e/feedback-triage-lifecycle.test.ts.** The inbox-drain wait's last-seen text is now the same summary, not the first 600 characters of the raw status JSON (which carried lastError verbatim). The wait itself is unchanged. The file's other waits are unchanged.
4. **tests/e2e/cli-unknown-command.test.ts** and **tests/helpers/cliOutcome.ts** (new). The outcome function moved out of the test file unchanged, as the exported cliOutcome, so it can be unit-tested. Both cases time the spawn with performance.now() and pass one outcome line as the message of every existing assertion: status, signal, the spawn error code from an exact set (ETIMEDOUT, ENOENT, EACCES, EAGAIN, ENOBUFS, ENOMEM, EPERM, EPIPE; else 'other'; or 'none'), elapsed ms, and stdout/stderr byte counts. The spawn, its 5000 ms limit and every assertion are unchanged.
5. **tests/unit/inbox-drain-diagnostics.test.ts** (new): the categories, unknown upper-case tokens (UND_ERR_PRIVATE_VALUE becomes undici-other, other unknown codes become other), the exact summary line, that raw text, paths and unknown fields do not appear, and malformed counts. Added 18 Dec: a URL carrying a synthetic token maps to fetch-failed, and the summary line keeps the URL and the token out.
6. **tests/unit/cli-outcome.test.ts** (new, 18 Dec). Synthetic spawn results only, with a fake URL (example.invalid), a fake path and a synthetic token: a known code (ETIMEDOUT) with its signal, an unknown code reported as 'other', and a clean answer. Each expects the exact line of status, signal, category, elapsed time and byte sizes, and that no URL, token, path or unknown code appears.

Semantic notes on the fixture typing (flagged for review):
- users [] versus absent: UserManager merges initialUsers only when present, so an empty list adds nobody; same behaviour.
- sessions.tmuxPath 'tmux' equals AgentServer's own default for an absent value (?? 'tmux'); projectDir is the same root as the top-level projectDir; the session manager in this test is a stub.
- scheduler is disabled, so quotaThresholds is not read.
- monitoring and updates values: AgentServer does not read the three monitoring fields; updates.autoApply is read only by the update routes, which this test does not call.
- The backup trigger is only written into the snapshot manifest; nothing branches on it, and the test does not read it.

## Decision-point inventory
None.

## 1. Over-block
None. No existing end-to-end predicate is added or changed; the new unit tests check only the helpers' message lines.

## 2. Under-block
None.

## 3. Level-of-abstraction fit
Test files and two test helpers only.

## 4. Signal vs authority compliance
Not applicable.

## 4b. Judgment-point check (Judgment Within Floors standard)
None.

## 5. Interactions
Both helpers are new: inboxDrainDiagnostics is used only by the two feedback tests, and cliOutcome only by the CLI test. The drain file's setup and its five tests behave exactly as before; only the first test's failure message is longer.

## 6. External surfaces
None. The added summaries carry no raw error text; the tests' other failure text is unchanged.

## 6b. Operator-surface quality (Operator-Surface Quality standard)
None.

## 7. Multi-machine posture (Cross-Machine Coherence)
None.

## 8. Rollback cost
Revert.

## Migration parity
None.

## Seen before

- **Searched:** "feedback-factory-drain-lifecycle", "feedback-triage-lifecycle", "inbox drain", "cli-unknown-command" and "drained" in failure records, kept-failed.json, test comments and merged changes (16 Dec 2026).
- **Found:** the drain wait failed on 27 Nov 2026 (fixed 2 s loop) and on 28 Nov 2026 on main 95305b7e; the triage test moved its inbox wait to a deadline in #4088 (1804072c, 28 Nov 2026) and the factory drain test in #4115 (deca6a13, 29 Nov 2026); #4612 (6c03b98f, 12 Dec 2026) covered the separate execute lifecycle; #4735 failed in the triage setup at the old 10 s hook limit on 16 Dec 2026, the same wait. For the CLI test, none found among earlier cases in the retained failure history (absent from kept-failed.json).
- **Differs:** the earlier fixes changed how long the tests wait. This changes nothing about waiting; it makes the next miss report its counts and error category when available, which this run could not. These clues may not establish a cause.

## Evidence
- runs/4b9b1a92e971/.local-verify-failures.json and .local-verify-reports/e2e-1.json.
- Gaps before the two feedback files were 37.9 s and 41.2 s, so their setups ran the full 30 s wait. The CLI case took 5130 ms; its status assertion (1) passed and the stderr assertion failed on an empty string.
- InboxDrainer.start() runs one pass at construction; the next pass is pollIntervalMs (60 000 in both tests) away.
- The triage summary line was withheld and no cause file was kept, so the error itself is unknown. The triage cause and the CLI time-out remain hypotheses.

## Checks
- 18 Dec revision (Operations 636ed281): the outcome function moved to tests/helpers/cliOutcome.ts with its own unit test, and the URL and synthetic-token cases added. Not yet run: its screen is pending, and the typecheck line below covers the original five files only.
- Increasing Throughput held r1 c06d5de3 (f6dcdb0d): the setup throw changed behavior (a drain finishing in the last 50 ms sleep would fail setup), the UND_ERR_ pattern and the CLI code pattern copied arbitrary upper-case text, and the two pre-existing type errors were left. r2 keeps setup byte-identical and attaches the summary to the first assertion, uses exact code sets, and types the fixture.
- narrow-typecheck on the five files: 0 errors, 0 in imports, 0 global (the two errors present on 64311b97 are fixed).
- Fixed-wait ratchet count 0 in all four test files, as on 64311b97.
- git diff --check clean.

# Side-Effects Review — the interactive pool and both headless transports launch tmux through the private file

**Version / slug:** `spawn-credentials-private-tmux-file-callers`
**Date:** `2026-12-15`
**Author:** `echo (Small Failures builder)`
**Second-pass reviewer:** `Jobs and Projects and Safe Build Updates (non-authors, in parallel)`

**Change class:** correction — corrects: observed: on 15 Dec 2026 at main cdc9d4bd, three tmux new-session callers outside SessionManager put secrets in the tmux client's argv: the interactive pool (src/providers/adapters/anthropic-interactive-pool/pool.ts) and the Anthropic headless transport pass CLAUDE_CODE_OAUTH_TOKEN or ANTHROPIC_API_KEY as -e flags, and the Anthropic and Codex headless transports pass the whole task prompt as an argument — surface: the three spawn calls, each a single execFileSync(tmuxPath, ['new-session', ...])

## Summary of the change

Stacked on the SessionManager credential car, which adds src/core/tmuxPrivateLaunch.ts. Each of the three callers now builds the same new-session argument list as before, writes it with prepareTmuxPrivateLaunch, runs `tmux start-server ; source-file <file>`, and removes the file in a finally. A file that cannot be prepared throws inside the existing try, so it is reported through each caller's existing spawn-failure error (whose text was already redacted). The Codex transport keeps its scrubbed parent environment on the client. Nothing else in the callers changes.

Two other callers were checked and left alone because they carry no secret: both Antigravity sign-in panes (setup-wizard pre-wizard and the sign-in hand-off) build their -e flags from the "review" allowlist, which drops every INSTAR_* name and keeps only PATH, HOME, USER, LOGNAME, SHELL, LANG, TERM, TMPDIR, TZ, LC_* and the auto-update switch. The remaining new-session callers (server.ts login and enrollment panes, codexHookArm, ServerSupervisor, TelegramLifeline) pass no credential in argv.

Tests: four test files that fake child_process and read the pool's or the Codex transport's new-session argv are added to the explicit opt-in list (tests/helpers/tmuxDirectArgvFakes.ts); each answers execFileSync with its own fake and never forwards it. The list check now accepts an entry that names any of the four callers or their adapter folders. tests/unit/metered-key-adapter-factories.test.ts, which arrives with the API-key car (it lands first), is on the list too: its execFileSync is its own fake and it reads the pool's and the headless transport's new-session argv. A new test (tests/unit/tmux-private-launch-callers.test.ts) runs each caller with node's own child_process against a fake tmux script that decodes the launch file: the client argv holds no credential or prompt, the decoded file holds them, the file is mode 600 and removed after, and an unsafe launch directory refuses the pool spawn with its usual error and runs no tmux. The same test fails 4 of 4 against the callers before this change.

## Decision-point inventory

- Launch transport for the three callers: private file, always, in production; refuse the spawn if the file cannot be prepared.

## 1. Over-block

A spawn is refused where the private launch directory cannot be made safe. Before, it would have launched with the secret in argv.

## 2. Under-block

None of the listed secret-bearing callers remain. A future new-session caller is not covered automatically.

## 3. Level-of-abstraction fit

Same helper as SessionManager; one call site each.

## 4. Signal vs authority compliance

Not applicable: a transport change, no judgment.

## 4b. Judgment-point check (Judgment Within Floors standard)

No LLM judgment.

## 5. Interactions

The tmux parsing and session-environment parity of the private file are proven by the SessionManager car's real-tmux tests (values with quotes, $, #{...}, backslash, newlines; full session and pane environment equal to a direct launch). The pool's set-option history step and both transports' later steps are unchanged.

## 6. External surfaces

None. A private file under the user's temp directory, removed at once.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No visible change.

## 7. Multi-machine posture (Cross-Machine Coherence)

Per machine and per user.

## 8. Rollback cost

Revert the commit; the three callers go back to argv.

## Migration parity

Source change only.

## Unverified, stated plainly

The author ran no test runner (the Studio refuses one). The new caller test and the opt-in list test ran unmodified under plain node with a small vitest stand-in (4/4 and the list case ok). The four opted-in test files run only in the screen.

## Seen before

- **Searched:** the SessionManager credential car, the Antigravity environment allowlist, the existing redacted spawn errors.
- **Found:** (searched 2026-12-15) the SessionManager car left these callers as a tracked follow-up; the spawn errors already hide argv.
- **Differs:** this moves the values themselves out of argv for the three callers that carry them.

## Conclusion

No tmux launch in the pool or the headless transports puts a credential or a task prompt in a process's arguments.

## Second-pass review

**Reviewer:** Jobs and Projects (non-author), 15 Dec 2026: CONCUR on the three call sites, the preserved Codex client environment and the four added fakes; flagged that the API-key car's metered-key test reads new-session too, so this car adds it to the opt-in list (it lands after that car). Safe Build Updates (non-author), 15 Dec 2026: CONCUR on the call sites, cleanup on every path, the callers left unchanged and the new test.

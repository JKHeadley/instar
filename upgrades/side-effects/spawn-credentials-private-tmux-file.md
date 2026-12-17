# Side-Effects Review — session credentials reach tmux through a private file, never a client argv

**Version / slug:** `spawn-credentials-private-tmux-file`
**Date:** `2026-12-15`
**Author:** `echo (Small Failures builder)`
**Second-pass reviewer:** `Safe Build Updates and Jobs and Projects (non-authors, in parallel)`

**Change class:** correction — corrects: observed: on 15 Dec 2026 the four SessionManager launch paths (headless, rerouted, interactive, triage) at main cdc9d4bd passed INSTAR_AUTH_TOKEN, a memory-session token, CLAUDE_CODE_OAUTH_TOKEN, ANTHROPIC_API_KEY and other secrets as tmux new-session -e arguments, so each value sat in the tmux client's argv, readable by any process on the machine for as long as the client ran — surface: src/core/SessionManager.ts runBoundedNewSession, the one function every SessionManager new-session goes through

## Summary of the change

runBoundedNewSession now writes the whole new-session command to a private file and runs `tmux start-server ; source-file <file>`, so the client argv holds only the file path. New module src/core/tmuxPrivateLaunch.ts: the file lives in a 0700 directory this user owns (refused when it is not a directory, belongs to another user, or is open to group or others), is opened exclusive at 0600 with a random name, is removed as soon as the client returns (success, error or timeout), is removed on any write or close failure, and a leftover older than a minute is swept on the next launch. Each argument is a single-quoted tmux config word, which tmux reads literally; a single quote inside is written as '"'"'. The session gets exactly the environment the -e flags set before, so readers of the session environment (SEC-107 detection, the login refresh, the reply scripts' origin token) are unaffected. ensureCleanTmuxServer still runs first, unchanged.

Tests: test files that fake child_process and read the new-session argv keep the old argv form only when they are named in tests/helpers/tmuxDirectArgvFakes.ts (40 SessionManager test files whose fake never hands a tmux call to the real child_process), and only while the execFileSync SessionManager uses is not node's own. tests/vitest-setup.ts installs that opt-in through a setter refused outside vitest, from an import-free module (src/core/tmuxPrivateLaunchOptIn.ts) so the setup file does not load the SafeFsExecutor -> SafeGitExecutor -> child_process chain (its older tmuxCleanServer import keeps its own child_process binding, as on main); production never installs it, so every production launch takes the private file.

## Decision-point inventory

- Launch transport: private file, always, in production. A file that cannot be prepared throws before tmux runs and the caller refuses the spawn (fail closed, never argv).
- Test-only opt-in: needs an installed opt-in, VITEST, a non-built-in exec from the caller, and a listed test file.

## 1. Over-block

A launch is refused when the private directory cannot be made safe (wrong owner, open permissions, not a directory) or the file cannot be written. That is new: before, such a machine would have launched with the secrets in argv.

## 2. Under-block

Other tmux new-session callers outside SessionManager still pass environment values in argv: the interactive pool (pool.ts, including CLAUDE_CODE_OAUTH_TOKEN), both agentic headless transports, the setup-wizard pre-wizard and the antigravity sign-in hand-off. They move onto the same helper in a tracked follow-up car (CMT-4969). The spawn's own `start-server ; source-file` client lives for milliseconds and carries no secret.

## 3. Level-of-abstraction fit

One choke point (runBoundedNewSession) covers all four SessionManager launch paths and every -e secret on them, without touching each call site.

## 4. Signal vs authority compliance

Not applicable: no judgment, a transport change.

## 4b. Judgment-point check (Judgment Within Floors standard)

No LLM judgment.

## 5. Interactions

The tmux config parser now reads the command. Proven on real tmux 3.8 against a direct -e launch: values with quotes, $HOME, ${HOME}, ~, #{...}, ;, backslash, %if, braces, newline and tab arrive unchanged, a 20,000-character and a blank value read back the same, a duplicate session still fails with tmux's own error, and the whole session environment and the pane's variable names (plus PATH, HOME, TMPDIR values) match a direct launch, both when the launch starts the server and when it is already running. The bounded-wait and slow-create identity lookup are unchanged.

## 6. External surfaces

None. A private file under the user's temp directory, removed at once.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No visible change; a refused launch surfaces through the existing spawn-failure path.

## 7. Multi-machine posture (Cross-Machine Coherence)

Per machine and per user; nothing shared.

## 8. Rollback cost

Revert the commit; launches go back to argv.

## Migration parity

Source change only; no installed file, hook or config changes.

## Unverified, stated plainly

The author ran no test runner (the Studio refuses one). The staged test file ran unmodified under plain node with a small vitest stand-in: 11/11, including real tmux on private sockets. The 40 opted-in test files run only in the screen. The opt-in list's checks (two known forwarders absent, every entry exists and names SessionManager and new-session) cannot prove how a listed fake will behave after a future edit; a change to a listed fake needs a reviewer's read.

## Seen before

- **Searched:** the tmux clean-server car (a tmux server keeps its starting client's argv), the Claude child auth env-file pattern (a 0600 file sourced and removed), the session-environment readers.
- **Found:** (searched 2026-12-15) the clean-server car accepted the spawn's own client argv as a residual of milliseconds; this car removes the secrets from that argv.
- **Differs:** the session environment is kept byte-for-byte, so no reader changes.
- **Found in screening (2026-12-15):** the first version had tests/vitest-setup.ts import tmuxPrivateLaunch. A setup file loads before a test file's vi.mock applies, so that pulled SafeFsExecutor -> SafeGitExecutor -> node:child_process in with the REAL module for every test file: it would have changed the child_process fake of every test that fakes child_process and runs git or file work through SafeGitExecutor or SafeFsExecutor (a ServerSupervisor preflight test read the real git status). The opt-in state now lives in src/core/tmuxPrivateLaunchOptIn.ts, which imports nothing; the setup file imports it instead of tmuxPrivateLaunch, and a static test asserts both (a source check: the full run is the runtime check).

## Conclusion

No SessionManager launch puts a credential in a process's arguments; the session still receives it in its environment.

## Second-pass review

**Reviewer:** Safe Build Updates (non-author), 15 Dec 2026: CONCUR on the quoting, the directory checks, cleanup on every path, the test switch, the start directory (every launch passes -c), and the environment-parity rows on real tmux; CONCUR again on the version that checks the caller's exec binding, and on the import-free opt-in module. Jobs and Projects (non-author), 15 Dec 2026: CONCUR after its holds were answered (partial-write removal, test scope, pane lifetime and a private test temp folder; synthetic client environment; an explicit opt-in list with forwarding fakes left out and a negative check), and again on the import-free opt-in module.

## Rebase onto main 8e38d2a7 and review follow-up (16 Dec 2026)
- Rebased onto main 8e38d2a7. One conflict in runBoundedNewSession: main's sessionFrameworkCache reset stays first, then the launch prepare. Identity concurred on the resolution (9431661b).
- Identity's follow-up, adopted (concurred 86309149): writeAll refuses a write that makes no progress (writeSync returning 0 or less with bytes left). Before, that loop could run indefinitely: the tmux timeout starts only after preparation, so it never bounded the write. The refusal goes through the existing failure path, which closes and removes the file and refuses the launch. Two unit cases cover it: a write that stalls after 7 bytes refuses at once and leaves no file; short writes that keep progressing still write the whole command.

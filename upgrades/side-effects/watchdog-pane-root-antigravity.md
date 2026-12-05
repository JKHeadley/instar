# Side-effects review: the stuck-command watchdog finds Antigravity sessions

**Tier:** 1, a narrow fix: about 40 lines of source across `SessionWatchdog.ts`, `frameworkProcessSignals.ts` and the Antigravity process signal, plus one new test file. Review rounds: 3. Round 1 found the Grok leader risk (answered by opt-in). Round 2 found that naming the framework in the watchdog breaks the framework-name check (answered by a signal field). Mini runs: v1 passed; the v2 result was lost to an output filter on my side and is not counted; the final run (07:53, tree 682075f6 = main 79f16491 plus this change) passed 3 files, 71 tests: SessionWatchdog-pane-root 8, frameworkProcessSignals 24, antigravity-tui-patterns 39, none skipped.
**Change class:** correction — corrects: observed: SessionWatchdog.getFrameworkPid matched only `claude`/`codex` as the tmux pane root, so an exec-launched Antigravity session (the agy wrapper execs `.../antigravity-cli/<ver>/antigravity`) was never found and stuck-command recovery never ran for it — surface: a command stuck inside an Antigravity session is noticed and interrupted, as it already is in Claude Code and Codex sessions

## What changes
`src/monitoring/SessionWatchdog.ts`:
- The pane-root match moves into an exported pure function, `paneRootIsFrameworkProcess(paneCmd, signals)`.
- Claude Code and Codex are matched exactly as before: bare name, login-shell dash, or path tail.
- Any other framework matches by its own registered `binaryPattern` (minus its `exclusionSubstrings`) ONLY when its process signal sets the new optional field `execsAsPaneRoot: true` (`src/monitoring/frameworkProcessSignals.ts`). The watchdog names no framework, so the framework-name check (`scripts/lint-framework-name-ratchet.mjs`) is unchanged.
- The Antigravity process signal (`AGY_PROCESS_SIGNAL` in `src/providers/adapters/antigravity-cli/control/agyPatterns.ts`) sets it. No other signal does.

## Why
Antigravity's launch line `exec`s the Homebrew wrapper, which `exec`s the cask's `antigravity` binary, so that binary is the pane root. The fast path skipped it, and the fallback only looks among the pane root's children for a framework binary, finding none. So `getFrameworkPid` returned null for every Antigravity session, and the watchdog skipped the stuck-command path for it entirely. A wedged build or a hung network call inside an Antigravity session stayed stuck until a person noticed.

## When it takes effect
Based on main after the Antigravity framework change (PR #4209, merged 2026-12-03 as 79f16491), which registered the Antigravity process signal. This change sets the field on that signal in both places it lives: `AGY_PROCESS_SIGNAL` and the `ANTIGRAVITY_CLI_SIGNAL` copy in `frameworkProcessSignals.ts`. Antigravity sessions are covered from this release; no other framework's behaviour changes.

## What happens once an Antigravity session is found
It is the existing watchdog path, unchanged:
- **Candidates** are the root's children (a bounded snapshot walk), minus the existing exclusions (MCP servers, browsers, shell snapshots).
- **Process shape:** agy 1.5.21 was probed as ONE process with the language server in-process (`control/agyHardKill.ts` on #4209). Its children are the commands it runs and the agent's own `.mcp.json` servers. Those are the same MCP commands Claude sessions run, already excluded by the `-mcp`, `/mcp`, `mcp-stdio-entry` and `mcp-remote` patterns.
- **The decision:** the same protected-wait rules, LLM judge, test-runner floor and escalation ladder (Ctrl+C, then SIGTERM, then SIGKILL on the CHILD, identity-checked before each signal; the session-level step goes through ReapAuthority).
- **Compaction-idle detection** also uses the found pid, but only to skip when children are active. Finding the pid makes that guard stricter, never looser.

## Deliberately left out
- **grok-build.** Its native `grok` binary is a pane root too. But its machine-shared leader process (`$GROK_HOME/leader.sock`, see `grok-build/control/grokHardKill.ts`) may sit in a session's tree, and nothing protects it from the escalation ladder. Stopping it would hurt other Grok sessions. It sets `execsAsPaneRoot` only after a probe shows the leader is not a descendant, or once it is protected. Follow-up tracked as commitment CMT-2663 (due 2026-12-06), and noted in `.instar/state/handoffs/agy-parity-scan-20261203.md`.
- **gemini-cli and pi-cli.** They run under `node`, so their pane root is `node` and matches nothing. This change does not address them.

## Signal vs authority
There is no new kind of authority: no new signal, kill path or decision rule. The existing stuck-command authority now reaches one more class of sessions (Antigravity, once its framework is in), which it already holds over Claude Code and Codex sessions.

## Risks considered
- **An Antigravity helper child judged stuck.** It is the same exposure as Claude Code's helpers today. The language server is in-process, and the MCP servers are excluded.
- **A false match on a pane root.** Shells (`-zsh`, `bash`), `node` and unrelated binaries match nothing, and this is tested. The Antigravity desktop app is excluded by its signal, also tested.
- **Rollback:** revert this commit.

## Tests
`tests/unit/SessionWatchdog-pane-root.test.ts`:
- Claude/Codex forms kept;
- shells, `node` and unrelated binaries rejected;
- the Antigravity cask path and `agy` found, using an Antigravity-shaped signal so the cases are real on main;
- the Antigravity desktop app excluded;
- Grok stays out;
- a pattern matches only with `execsAsPaneRoot: true`;
- no shipped signal other than Antigravity opts in;
- the registered Antigravity signal opts in and matches the cask binary (unconditional; see Follow-on).

`tests/unit/SessionWatchdog-nonblocking.test.ts` is unchanged.

## Class-Closure Declaration (display-only mirror)
Not applicable: this change adds no self-triggered action (no new restart, respawn, spawn, notify, retry or kill emit). It widens which sessions an existing, judge-gated path examines.

## Follow-on (2026-12-04)
An independent reviewer objected that the last test above was conditional: `it.skipIf(...)` skipped it whenever the shipped registry had no `antigravity-cli` signal. Antigravity is registered on main, so the test ran on both verifiers, but a later change that dropped the registration would turn the test into a skip instead of a failure, hiding exactly the regression it exists to catch. The test is now a plain `it(...)` that first asserts the registry contains `antigravity-cli`, then asserts the cask binary matches. The note about trees that predate the Antigravity framework is removed: the branch now carries main, where the framework exists. Test-only change; no runtime behaviour changes. Same tier (1), same rollback (revert).

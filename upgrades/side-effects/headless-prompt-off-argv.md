# Side-Effects Review — headless job prompts leave argv; the tmux server never starts from a secret-bearing argv

**Version / slug:** `headless-prompt-off-argv`
**Date:** `2026-12-09`
**Author:** `Echo`
**Second-pass reviewer:** `Identity and Security Levels session (security owner, named by the Chief of Staff 5c2924b2)`

## Summary of the change

This is car 1 of CMT-136 (CMT-169), as scoped by the Chief of Staff in 5c2924b2 and ee43449d, with Identity's design concurrence in 6ab6910a. There are two parts.

**1. The prompt leaves argv (scheduled jobs and other headless spawns).** `SessionManager` ran headless Claude and Codex jobs as `tmux new-session … <cli> … -p <prompt>` (Claude) or `… exec … -m <model> <prompt>` (Codex). The pane process is the CLI itself, exec'd without a shell, so the whole job prompt sat in its argv, readable in `ps`, for the length of the job. It also sat in the tmux client argv during the spawn.

Now, on the final argv after every flag insertion, `moveHeadlessPromptToStdin` (`src/core/frameworkSessionLaunch.ts`) does three things:
- removes the prompt: Claude keeps a bare `-p`, which reads stdin (measured on claude 2.1.340), and Codex gets `-` (per `codex exec --help` 0.172.0);
- writes the prompt to `prompt.txt` (mode 0600) in a fresh `mkdtemp` directory (mode 0700);
- launches `/bin/sh -c 'exec <"$0" && rm -f -- "$0" && rmdir -- "${0%/*}" && exec "$@"' <file> <cli argv…>`.

The shell opens the file as stdin, deletes the file and its directory, then execs the CLI. The pane process is still the CLI, and nothing in its argv carries the prompt. The file is gone before the CLI starts. If `new-session` fails, the spawn's catch removes the directory. If the prompt is not where it is expected (a value after `-p` for Claude, the exact prompt as the last element for Codex), or the framework is not in `HEADLESS_STDIN_PROMPT_ARG`, the argv is left unchanged.

**2. The tmux server never starts from a secret-bearing argv.** A tmux server keeps, for its whole life, the argv of the client that started it. Every spawn's `new-session` argv carries `-e` secrets (`INSTAR_AUTH_TOKEN`, and on some paths a Claude login token or API key). So if a spawn starts the server, those secrets stay in `ps` until the server exits.

`ensureCleanTmuxServer()` (logic in `src/core/tmuxCleanServer.ts`) runs before each of the four `runBoundedNewSession` call sites. It must PROVE that a persistent server is up, or the spawn is refused:
- It reads `tmux show-options -gv exit-empty`. That read never starts a server; with none running it exits 1 ("error connecting … No such file or directory", checked on tmux 3.7c). `off` means proven, and nothing more runs.
- If no server answers, it runs `tmux start-server ; set-option -g exit-empty off`. If a server answers with `on`, it runs `set-option -g exit-empty off`, so that server cannot exit between this check and `new-session`.
- It then reads `exit-empty` back again. Anything but `off` throws `TmuxCleanServerUnavailableError`: no server, no answer within 5 s, a failed start, a failed set, or a started server that already exited. Each of the four callers' existing catch then refuses the spawn before `new-session` runs. That catch also revokes the origin session, and on the headless path it removes the prompt's private directory.

Review fix (Identity 6bafe147, PASS-WITH-FIXES). The first version caught every failure and let the spawn go ahead. If the clean start failed, or the started exit-empty server exited, the secret-bearing `new-session` would start the server itself, recreating the long-lived leak. The check now fails closed. `exit-empty off` is accepted only after it is read back from the server.

I verified this on an isolated socket (`-L cmt169probe`):
- `show-options` exits 1 with no server, `start-server ; set-option -g exit-empty off` exits 0, and the read-back is `off`;
- the server survives with no sessions;
- its argv stays `tmux -L … start-server ; set-option -g exit-empty off` after a later `new-session -e SECRET_PROBE=x`.

The `-e` values themselves are unchanged.

Tests: every test config shares `tests/vitest-setup.ts`, and it lifts the check (`setCleanTmuxServerCheckForTests(() => {})`). The spawn tests fake `child_process` and answer `''` to tmux commands they do not model, so the real check would refuse every spawn they drive. The check also must never touch a machine's real default tmux server. The real check is tested against a fake tmux binary, and one spawn test restores a refusing check end to end. The setter is test-only by enforcement: it throws unless `VITEST` is set, so production code cannot lift the check (tested).

## Decision-point inventory

None added. Two fixed fact tables (which frameworks read stdin) and one fixed safeguard, which now refuses when it cannot prove its condition.

## 1. Over-block

The same prompt reaches the same CLI, and the same env reaches the session. New, on purpose: when tmux does not answer within 5 s, or a persistent server cannot be proven, the spawn is refused with "tmux server could not be proven clean and persistent". Before, it went ahead. A tmux that hangs or cannot start would almost always fail the `new-session` that follows anyway, so the practical change is in the narrow case where the clean start fails but a secret-bearing start would have succeeded. That case is exactly the leak.

## 2. Under-block (residuals, recorded and accepted)

Accepted by the Chief of Staff (ee43449d) and Identity (6ab6910a):
- The spawn's own tmux client argv still carries the `-e` secrets for the milliseconds the client runs.
- Values in a tmux session's environment are readable by any same-user process through `tmux show-environment`.
- Moving secrets out of tmux would break SEC-107 credential-stripped detection (`originOmitted`) and the login-key read (`sessionLaunchKey`). That is a separate spec, not started.

Not closed by this car:
- The prompt file is 0600 and its directory 0700. That protects it from other OS users, but not from same-user sibling processes during the short window between writing the file and the wrapper deleting it. During that window the path is in the tmux client and pane argv.
- This change claims no confidentiality between processes of the same user (the same limit Identity required stated on car 2).
- A server that was already running before the check is used as it is. The check proves that it is persistent, not how it was first started. A server started by an older build from a secret-bearing argv keeps that argv until it exits, for example at a reboot.

Not changed, and listed as known:
- Gemini, Pi and Grok headless (not in the map; Grok already uses a prompt file).
- The dormant Anthropic and Codex adapter sessions.
- The project-round prompt, which carries no secret text but takes the same headless path, so it is covered for Claude and Codex anyway.
- The interactive, triage and rerouted spawns get the clean-server safeguard. Their prompts are delivered as they were: the rerouted and confined lanes already use a file.

On Echo, the M5's tmux server (pid 1488) was started by the launcher with only `-e GIT_TERMINAL_PROMPT=0` (variable names checked, never values). The permanent case was therefore not present there. Other machines were not measured; the safeguard covers them either way.

## Framework generality

The change routes through the framework abstraction. `moveHeadlessPromptToStdin` takes the framework id and decides from one per-framework fact table, `HEADLESS_STDIN_PROMPT_ARG`, keyed by the `frameworkFacts` constants. The table says whether that engine's headless CLI reads its prompt from stdin, and what stands in the prompt slot.
- claude-code: measured stdin. The slot is dropped and `-p` stays.
- codex-cli: documented stdin. The slot becomes `-`.
- gemini-cli and pi-cli: not listed. Their stdin behaviour is not measured, so their argv is returned unchanged. Adding one later is one table row plus a measurement.
- grok-build: not listed. It already uses `--prompt-file`.
- antigravity-cli: not listed. It already uses its own stdin wrapper.
- A future framework is untouched until it is added.

The shell wrapper itself is engine-neutral: it delivers a file on stdin to whatever argv follows. `ensureCleanTmuxServer` is about the tmux host, not any engine, so it applies to every framework's spawn.

## 3. Level-of-abstraction fit

The prompt move sits at the one place that has the final argv, just before `new-session`. Earlier code inserts flags before `-p` (confinement, MCP config, continuity, advisor), so doing the move in the builder would have broken those insertions and the pipe spawner's placeholder. The server check sits beside each `runBoundedNewSession` call, not inside it, so the bounded-spawn accounting (one recorded `tmux.new-session` per spawn) is unchanged.

## 4. Signal vs authority compliance

No authority added or removed.

## 4b. Judgment-point check

No judgment added.

## 5. Interactions

- The launch record (`captureLaunchRecord`) slices the tmux argv from the binary path onward. The binary still appears, after the wrapper, so the record keeps the CLI argv, now without the prompt. `session.prompt` still holds the prompt, as before.
- Confined launches prefix `/usr/bin/env -i …`. The wrapper execs that whole argv, so `env -i` still starts the CLI with the allowlisted env and stdin.
- `assertClaudeConfinementContract` runs on the argv before the move. The move only removes the prompt value.
- Claude's variadic options (`--allowedTools`, `--tools`) no longer have a prompt positional after them to swallow.
- Tests:
  - New: `tests/unit/headless-prompt-off-argv.test.ts` covers Claude and Codex shapes, inserted flags, the unknown-shape fallthrough, the map contents, and a real `/bin/sh` run showing stdin delivered, the file and directory gone before exec, and no prompt in the program's argv. It also covers `ensureCleanTmuxServer` against a fake tmux that behaves like the real one. Proven cases:
- a persistent server: one read, nothing else;
- no server: a clean start, then the read-back;
- a server with `exit-empty on`: set off, then the read-back.

It refuses (throws) when the start fails, when the started server is gone before the read-back, when the set fails, when tmux does not answer in time, and when tmux is missing. With the real check restored, SessionManager's method propagates the refusal.
  - New in `tests/unit/headless-spawn-reroute.test.ts`: with a refusing check, `spawnSession` rejects, no `new-session` runs, and no prompt directory is left behind.
  - Updated, because they asserted the prompt as the last argument: `headless-spawn-reroute` (V1, V5, delivery truth), `session-headless-continuity`, `session-manager-job-confinement`, and `session-manager-threadline-mcp-spawn` (normalises the random prompt path). Each now reads the prompt from the file.
  - Run green on this tree, 30 files: these plus bounded-new-session, job-launch-spawn, codex-model-swap-wiring, session-manager-confined-spawn, session-manager-telemetry-env, session-spawn-gh-token, session-spawn-no-lifeline-secret, session-manager-triage-spawn, pi-framework-phase-a, session-manager-behavioral, interactive-session-cap, session-manager-confined-reroute, session-manager-terminate, job-capacity-episode, session-manager-idle-veto-backoff, framework-id-ratchet, headless-lane-entrypoint-census, lint-no-unfunneled-headless-launch, headless-launch-lint-evasions, HealthChecker, spawn-error-token-leak, session-manager-origin-lifecycle, work-evidence and zombie-kill-topic-binding.
  - Not run by hand on the M5: integration and e2e suites that spawn real headless jobs. They are left to the verify line.
  - Verify run 245b2340 (PR #4523) found one e2e failure: `tests/e2e/lifecycle.test.ts` "delivers the ultracode keyword through the real API → tmux → Claude argv path". Its mock Claude (`createMockClaude` in `tests/helpers/setup.ts`) logged only its argv, and the prompt now arrives on stdin, so the expected prompt text never reached the log. This was the intended behaviour change, not a product fault. The mock now also logs a prompt that arrives on stdin, but only when stdin is a regular file (the wrapper's private file, which is still readable after it is deleted). So it never blocks on an interactive pane's terminal or on an open pipe. Checked by hand: the wrapper's unlinked file reads as a regular file and its text comes through, while a pipe and /dev/null do not count. The other users of the mock (job-launch-lifecycle, job-run-history-lifecycle, session-management-e2e, scheduler-basic, session-lifecycle) assert only flags or completion, not the prompt.

## 6. External surfaces

None: no routes, config or messages change.

## 7. Multi-machine posture

Per machine and unchanged. Each machine's SessionManager guards its own tmux server.

## 8. Rollback cost

- The prompt part: one line, by emptying `HEADLESS_STDIN_PROMPT_ARG`.
- The server part: remove the four `ensureCleanTmuxServer()` calls, or revert the commit.
- No state changes. A server started with `exit-empty off` simply stays up while empty until it is killed.

## Conclusion

This keeps job prompts out of the process list for the live Claude and Codex job lanes, and keeps a spawn's secrets out of the tmux server's lifetime argv. The two residuals are recorded. Ship after the security owner's review of the code.

## Second-pass review (if required)

**Reviewer:** Identity and Security Levels session (non-author). Design concurrence 6ab6910a. Code review 6bafe147, 2026-12-09: PASS-WITH-FIXES. The clean-server setup failed open: if the clean start failed or the exit-empty server exited, the secret-bearing new-session could start the server itself. Fixed in c14c34fe0: the check now proves exit-empty is off by read-back and refuses the spawn before new-session otherwise. Re-review 348fb086: PASS. It "reads exit-empty without starting tmux, starts or corrects the server through a clean argv, verifies the persistent setting again, and throws before new-session if proof is unavailable". The test-only setter and the documented older-server residual were both judged acceptable. Concurred. The claim is scoped, as Identity asked, to the server this change establishes. After the re-review, one stricter test-only guard landed (the setter throws unless VITEST is set). Identity was told about it, and it adds no authority.

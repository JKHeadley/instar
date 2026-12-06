# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Pi sessions and jobs now run the dangerous-command guard that Claude Code, Codex, Antigravity and Gemini CLI sessions run.

- A new built-in hook, `.instar/hooks/instar/pi-pretool-guard.js`, is a Pi extension. It sends every Pi tool call other than the file tools, and every command typed with `!`, to the shared pre-tool adapter, and blocks the call unless the adapter answers allow. It supplies Pi's `bash` tool itself, so a shell command prefix or custom shell in Pi's settings cannot change a checked command. When the guard has guidance for a command (safety level 2), the command runs and the guidance is put ahead of its result. It is installed by `instar init` and rewritten on every update and at every Pi launch.
- Pi sessions and jobs Instar starts run with `--offline -ne -e <the extension>`: the person's own Pi extensions and packages are off in those sessions, and the person is told once per machine, in plain words, what was left out. Their own Pi runs are unaffected.
- A Pi launch is refused, with a plain notice, when the extension cannot be written, the adapter or command guard on disk is from before this release, or no node binary is found.
- Instar's quick one-off Pi calls, and the Pi RPC client, run with no tools; the RPC client refuses Pi's direct shell command.
- Pipe mode is off for every engine except Claude Code and Codex (the pipe spawner only knows those two programs); messages on other engines take the interactive route.
- The dangerous-command guard now blocks a call whose hook input it cannot read (it reads with `python3`, then `node`), instead of treating it as an empty command. This closes a gap on every engine that sends the command on standard input, on machines without a working `python3`.
- Pi sessions that were already running when this update arrived have no guard until they are restarted.

## What to Tell Your User

When I work through Pi, the same safety check now runs that already protects my other engines: a destructive command is refused before it runs. In sessions I start, your own Pi plug-ins and shell settings are switched off so the check sees exactly what runs; I'll tell you once if you have any, and if your AI model came from one of them I can set it up another way. Your own Pi runs are not affected.

## Summary of New Capabilities

The dangerous-command guard on Pi sessions, jobs and `!` commands, fail-closed; no tools on Pi one-shot and RPC calls; a fix that makes the shared command guard block input it cannot read on every engine.

## Evidence

- tests/unit/pi-pretool-guard-adapter.test.ts: the real adapter under `--engine pi` with the real guard: deny, allow, known and unknown tools, `mcp_` names, the protocol field, guidance, signals, stdin-only transport, long commands; the guard's input read with `python3` and `node` unusable.
- tests/unit/pi-pretool-guard-extension.test.ts: the rendered extension with a stubbed Pi module: every fail-closed answer, the deadline, a stuck adapter, cancellation, guidance ahead of the result, its own `bash` tool, `!` commands, and the real adapter with a guard that times out.
- tests/unit/pi-guard-launch.test.ts: the launch member, the operator-settings read and notice record, the one-shot and RPC builders, pipe mode, the rollback deletion step.
- tests/integration/pi-guard-spawn.test.ts: the production SessionManager paths for an interactive, a resumed and a job Pi spawn, and refusals with no tmux window.
- tests/integration/pi-pretool-guard-migration.test.ts and tests/e2e/pi-pretool-guard-lifecycle.test.ts.
- The live proof on a throwaway agent (spec section 4.2) runs before merge.

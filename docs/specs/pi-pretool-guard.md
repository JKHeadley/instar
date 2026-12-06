---
title: "Pre-tool guard for Pi sessions and jobs, and no tools on Pi one-shot calls"
slug: pi-pretool-guard
date: 2026-12-05
author: echo
status: draft
parent-principle: "Framework-Agnostic — and Framework-Optimizing"
eli16-overview: docs/specs/pi-pretool-guard.eli16.md
review-convergence: "2026-12-05T18:26:20.504Z"
review-iterations: 14
review-completed-at: "2026-12-05T18:26:20.504Z"
review-report: "docs/specs/reports/pi-pretool-guard-convergence.md"
related-work-review-sha256: 7e85a656efa4134f8439a14e0440cea4ade396e0f6cf43d681738c38cf35b2c9
cross-model-review: "codex-cli:gpt-6.2-astra"
single-run-completable: true
frontloaded-decisions: 12
cheap-to-change-tags: 0
contested-then-cleared: 0
approved: true
approved-by: "echo (agent), 2026-12-05 10:26 PST: author self-approval under spec-converge SKILL.md (the agent approves its own converged spec; this spec amends neither the constitution nor a CODEOWNERS path), after reading the convergence report docs/specs/reports/pi-pretool-guard-convergence.md through round 14 (rounds 13-14 changed only carrier formatting)"
---

# Pre-tool guard for Pi sessions and jobs, and no tools on Pi one-shot calls

## 1. Problem

Claude Code and Codex sessions run the **dangerous-command guard** (`dangerous-command-guard.sh`) before every shell command and the **external-operation gate** (`external-operation-gate.js`) before every MCP call. The parent change (`docs/specs/engine-guard-hooks-agy-gemini.md`, PR #4249) gives Antigravity and Gemini CLI the same two guards through one adapter, `.instar/hooks/instar/engine-pretool-adapter.js`, and named Pi as this separate change.

Pi (`pi-cli`) gets neither guard today:
- **Pi sessions and jobs.** The interactive launch (`src/core/frameworkSessionLaunch.ts:676`) and the job launch (`:1385`) pass no hook of any kind. Pi has no permission prompts at all: every tool runs as soon as the model asks for it.
- **Pi one-shot calls.** Instar's own quick LLM calls through Pi (`buildPiOneShotArgv`, `src/providers/adapters/pi-cli/transport/piSpawn.ts:49`) run `pi -p` with Pi's built-in tools on, `bash`, `edit` and `write` included. Claude's one-shot calls pass an empty allowed-tools list (`ClaudeCliIntelligenceProvider.ts:95`) and Codex's run in a read-only sandbox (`openai-codex/transport/oneShotCompletion.ts:37`), so neither can change anything.

At class level: on Pi an injected instruction could reach a destructive command with no deterministic check in the way, in a session, a job, or one of Instar's own one-shot calls. On Claude and Codex the same instruction meets the guard or has no tool to use. That is a missing safety floor, not a design choice.

**Pi's own mechanism.** Pi has no hook file. An extension (a JavaScript or TypeScript module loaded with `-e <path>`) may subscribe to the `tool_call` event, which fires before each tool runs. A handler that returns `{ block: true, reason }` stops the call and the reason is returned to the model as the tool's result. A handler that throws also stops the call (`docs/extensions.md`, "tool_call errors block the tool (fail-safe)").

**Evidence gathered for this spec** on the installed Pi 0.78.1 on the Studio, with no account: a local OpenAI-compatible stand-in model that always asks for one `bash` call, registered as a Pi provider in a temporary Pi config folder (the real login file is never read). Results, recorded with the probe scripts in the author's evidence folder:
1. A `-e` extension returning `{ block: true }` stopped the call; the model's next request carried the reason; the command did not run.
2. **With extension discovery on** (Pi's default), an extension in the launch folder's `.pi/extensions/` rewrote the command **after** the `-e` extension had checked and allowed it, and the rewritten command ran. Cause, read in the installed source: `resource-loader.js` orders explicit `-e` extensions first (`mergePaths(cliEnabledExtensions, enabledExtensions)`), and `runner.js` `emitToolCall` runs handlers in that order, each free to change `event.input`.
3. With discovery off (`-ne`), the folder extension was not loaded and nothing rewrote the call; `-e` paths still load. `-ne` drops global, settings-listed and package extensions as well (`resource-loader.js:271` keeps only the `-e` list). Measured: the launch-folder extension, in print mode. Read in source only, pending the live proof (4.2, cases 3b-3f) before merge: the global folder, settings-listed and package extensions, and interactive sessions and jobs.
4. A missing `-e` path stops Pi before it starts (exit 1, "Extension path does not exist"); no tool runs.
5. A `tool_call` handler that throws stops the call.
6. An extension that fails to load (a throw at the top level, a throw in its factory, a syntax error) stops Pi before it starts (exit 1), in every mode (`main.js:571-573`).
7. **Settings change the command after the check.** With `{"shellCommandPrefix": …}` in the launch folder's `.pi/settings.json` and discovery off, the guard saw only the model's command, and the prefix ran too (`tools/bash.js:193` runs `prefix + "\n" + command`; `shellPath` likewise picks the shell, `agent-session.js:1897-1906`). An extension that registers its own `bash` tool built with Pi's exported `createBashToolDefinition(cwd, {})` (no prefix, default shell) closed it: the guard saw the command, the command ran, the prefix did not.
8. `--no-tools` in print mode: the model was offered no tools; its `bash` call came back "Tool bash not found"; nothing ran.

**Scope rule for this change.** Pi sessions and jobs get the same pre-tool guard Claude Code and Codex sessions have, with the posture those engines have; Pi one-shot calls get the no-tools posture Claude one-shots have. A mechanism is in scope only if the guard needs it to see and stop the real call on Pi (evidence 2 and 7 are why discovery is off and Instar supplies the `bash` tool). Protection beyond Claude and Codex posture is section 6, as in the parent.

## 2. Design

### 2.1 The adapter learns a third engine: `--engine pi`

The parent's adapter (section 2.1 there) is reused, not copied. It gains `pi` as a third accepted `--engine` value with its own row in its per-engine table:
- **Input shape** (written by Instar's own extension, 2.2, so it is exact, not a documented guess): `{ "tool_name": <Pi tool name>, "tool_input": <the tool's input object> }`.
- **Shell:** `bash`, command text in `command`.
- **Known other tools (no guard, as on Claude):** `read`, `edit`, `write`, `grep`, `find`, `ls` (Pi 0.78.1's built-in tools). On Claude the command guard is registered only on `Bash` and the gate only on `mcp__.*` (`instarSettingsHooks.ts`), so file tools run without either. The extension answers these itself (2.2); the row keeps them so the adapter's answer is the same if it is ever asked.
- **MCP:** the parent's Gemini rule, unchanged: a name starting `mcp_` carries no server identity, so it is blocked as `mcp-server-unknown` (Pi has no MCP client of its own, and with discovery off no extension can add one).
- **Unknown tool:** the parent's rule: a command-shaped field (`command`, `cmd`, `CommandLine`) → the command guard; otherwise allowed, logged and signalled (`not-covered`). With discovery off and Instar's extension registering only `bash`, an unknown name means a new Pi built-in, which the version canary (2.5) surfaces.
- **Project folder:** `INSTAR_AGENT_HOME`; **version:** `INSTAR_ENGINE_VERSION` (both set by the launch, 2.3).
- **Verdict output:** `{ "decision": "allow" }` or `{ "decision": "deny", "reason": ... }`, the shape the adapter writes for agy; on an allow that carries guidance (the command guard's self-verification text at safety level 2), `{ "decision": "allow", "guidance": <text> }`, logged `allowed-guidance-returned`. Every fail-closed rule of the parent's section 2.2 applies unchanged.
- **Stopped from outside:** on `SIGTERM` the adapter kills its running guard, writes a deny and exits, so the extension's deadline (2.2) leaves no guard process behind. Under Pi the adapter starts the guard inside its own process group (the extension started the adapter as a new group), so one group holds the adapter, the guard and the guard's children, and the extension's group kill ends them all even when the adapter itself is stuck. On its own guard budget the adapter kills the guard and lets go of the guard's output pipes, so a child the guard left running cannot hold the deny back; the extension ends that child when the adapter exits. agy and Gemini keep the parent's layout, a group per guard.

**Foundation fix, every engine: the command guard blocks input it cannot read.** The shipped guard takes the command from its first argument (Claude's hook) or, when that is empty, reads the hook event from stdin through `python3` (Codex, and the adapter), and treated a failed read as an empty command: that matches no pattern, exits 0 with no output, and the adapter and Codex both read it as allow. So on a machine without a working `python3`, every Codex, agy, Gemini and Pi shell call would be allowed. The guard now reads stdin once into a variable, parses it with `python3`, then with `node` if `python3` is missing or fails, and **blocks (exit 2, its usual block) when stdin had bytes and neither could parse it**; input that parses but carries no command passes as before, and both parsers block a `tool_input` that is not an object. This is the guard file every engine shares, so the fix closes the class on all of them. Both copies get it: the one `migrateHooks` writes on every update and the one `init` writes for a new agent, which had the same read. This takes up one narrow piece of the parent's held item "changing the guards themselves" (parent section 6): the read fix only, because it is a fail-open shared by every engine and leaving it would keep Pi, and Codex, unguarded on such a machine. The parent's other held guard changes (the gate's parse fail-open and the pattern veto) stay held under CMT-2710. Existing callers are covered: Claude passes the command as an argument and never reaches the read; Codex, agy, Gemini and Pi send stdin, and the tests run each payload shape through the new read. (The setup template in `src/templates/hooks/` reads only its first argument, Claude's path, and has no stdin read to fix.) The adapter keeps sending the command on stdin only: an argument would show the command, and any secret in it, to anyone listing processes. Unit tests run the real guard with `python3` and `node` hidden from `PATH` (stdin input → block; argument input → checked normally), with `python3` hidden but `node` present (stdin input checked normally), and with two commands over 128 KiB through the adapter, one harmless and one destructive of the same length: the harmless one is allowed and the destructive one is denied with the matching guard rule's reason, so neither result can come from an unreadable input.

### 2.2 Instar's Pi extension: `.instar/hooks/instar/pi-pretool-guard.js`

A built-in hook file, rendered from one string like the adapter and always overwritten. It does four things.

**1. Supplies Pi's `bash` tool.** It registers `bash` built with Pi's own exported `createBashToolDefinition(<folder>, {})` (the pattern of Pi's `bash-spawn-hook.ts` example), built for each call in the session's folder (`ctx.cwd`, which a resumed session can change), so a model's shell call runs exactly the command the guard checked, in Pi's default shell, in the folder the file tools use: a `shellCommandPrefix` or `shellPath` in the global or launch folder's Pi settings does not apply (evidence 7). An extension tool registered under a built-in's name replaces it in every mode, and `--tools`/`--no-tools` filter it as they filter the built-in (`agent-session.js:1823, 1868-1871`). The import, `@earendil-works/pi-coding-agent`, is provided to extensions by Pi's loader under that name and the earlier `@mariozechner/pi-coding-agent` name, in the npm build and the single-binary build alike (`extensions/loader.js:40-45`); if it ever fails, the extension fails to load and Pi does not start (evidence 6). Pi's interactive mode shows a one-line note that a built-in tool was replaced.

**2. Checks every `tool_call`.**
- `read`, `edit`, `write`, `grep`, `find`, `ls` → allowed in the extension, with no adapter run (the adapter would allow them without a guard; running it would only add a process start per file call and push file contents through stdin). The list is one TypeScript constant that both the extension rendering and the adapter's `pi` row are rendered from.
- Every other tool → the adapter: `<node> <agent home>/.instar/hooks/instar/engine-pretool-adapter.js --engine pi`, started without a shell (an argument array), `{tool_name, tool_input}` written to its stdin, which is the only place the model-chosen input goes.
- `allow` → nothing returned (the call proceeds). `deny` → `{ block: true, reason }`.
- `allow` with `guidance` → **the call runs and the model is shown the text**, as on Claude, where an allow with guidance runs the command and gives the model the text. The extension keeps the guidance under the call's id (Pi's `toolCallId`, the same value on both events, `agent-session.js:188, 207`) together with the call's input, since a provider may reuse ids across turns, passes the call, and its `tool_result` handler puts the text ahead of that call's result, so the model reads it with the output (`runner.js` `emitToolResult` lets a handler replace the result's content; Pi calls it for a failed command too). Guidance waits for its call's result however long the call runs, and every entry is cleared at Pi's `turn_end` (`agent-session.js:370`, after all of the turn's tool results), so a whole batch keeps its guidance and a call cancelled before it ran leaves nothing behind. This closes the parent's "guidance not delivered" gap for Pi without holding up the command.
- **Anything else blocks:** no answer, an answer that is not one line of JSON, a non-zero exit, a start failure, or no answer within **20 s** (2.7). On its deadline the extension sends the adapter `SIGTERM`; when the turn is cancelled (`ctx.signal`, the Esc key) it sends `SIGINT`; either way it kills the adapter's process group 1 s later and blocks. The adapter, on either signal, kills its running guard and logs a deny: `deadline:extension` (raised as a signal, like the adapter's own deadlines) or `aborted` (not raised). Under Pi the adapter runs the guard inside its own process group rather than a new one, so the extension's group kill also ends the guard when the adapter itself is stuck. A block the extension makes on its own (no node path, the adapter failing to start, exiting non-zero, or answering something unreadable) is appended to the adapter's log as `adapter-error:extension-<kind>`, so the same signals raise it; with no agent folder there is no log to write, and the reason goes to the model only. When the adapter is still running a second after the extension's signal, it is stuck and wrote nothing, so the extension logs `adapter-error:extension-unresponsive` without naming a cause; an adapter that answered the signal logged its own deny, so one stuck call is counted once. When the adapter exits, for any reason, the extension kills what is left of its process group, so a guard child left behind by the adapter's own earlier timeout ends too.

**3. Checks `!` commands (`user_bash`).** In Pi's interactive mode a line starting `!` runs as a shell command through the `user_bash` event, not `tool_call` (`interactive-mode.js:4608`). Every line Instar types into a session begins with its own prefix (`[telegram:…]` and the like), so this covers a person at the terminal; it goes beyond strict Claude parity (whether Claude Code's own `!` mode runs PreToolUse hooks was not measured) and is kept because it costs nothing, shares the adapter, and fails closed. The extension sends the command to the adapter the same way. A deny, an error or a deadline returns a result in place of running it ("Instar's safety guard blocked this command: …", exit 1). A person typed the command, so guidance does not block it: the command runs, with the guidance printed ahead of its output, which is Claude's order (show the text, then run). An allow returns operations that run the original command in Pi's default shell, because Pi applies the settings prefix to `user_bash` even when an extension supplies the operations (`agent-session.js:2057-2061`). Pi creates the abort controller for a `!` command only after the handler returns, so Esc cannot end the wait for the adapter here; the 20 s deadline bounds it. Pi swallows a `user_bash` handler that throws instead of blocking (`runner.js` `emitUserBash`), so this handler never throws: its whole body returns the blocked result on any error.

**Names its protocol.** Every call the extension sends carries `instar_protocol: "pi-1"`, and the adapter under `--engine pi` denies (`adapter-error:protocol`) a call without it or with another value. A running session keeps its extension in memory and calls whatever adapter is on disk, so a later protocol change fails closed instead of misreading the call. A later change to the protocol must keep the adapter answering the earlier one until the Pi sessions launched with it have ended, the same condition as the rollback (section 5).

**4. Finds its inputs, or blocks.** The node binary comes from `INSTAR_GUARD_NODE` and the agent home from `INSTAR_AGENT_HOME`, both set by the launch (2.3). If either is missing or not an absolute path, every call and every `!` command is blocked with a plain reason. It never uses `process.execPath`: in Pi's single-binary build that is the Pi binary itself.

It writes nothing to disk and imports only Node built-ins and the one Pi module above.

### 2.3 The launch: one new table member, `prepareLaunch`

The parent's per-engine table (`ENGINE_PRETOOL_GUARDS`, `src/providers/adapters/engineSessionHooks.ts`) gains an optional member:

`prepareLaunch(ctx): { argv: string[]; envOverrides: Record<string,string> }`

For `pi-cli` it:
1. Requires the adapter to exist and to speak this release's Pi protocol: its first lines must include the marker `// instar-adapter-protocol: pi-1`, which the adapter literal takes from the same constant the launch checks (raised when the `--engine pi` input or answer shape changes). An older adapter, one written before an update finished, is refused at launch instead of leaving a session that looks guarded and fails on its first shell call. The command guard beside it must likewise be this release's: it must contain the text only the fixed guard prints ("could not read this command's hook input", 2.1), so an update interrupted after the adapter but before the guard cannot start a Pi session on the guard that allowed unreadable input. Both `init` and the migrator now write the command guard atomically (a temporary file renamed into place, as the adapter and extension already are), so no reader, launch check or running session, ever sees a partly written guard; the text check therefore distinguishes only a whole old guard from a whole new one, which is what it is for. Any order of the two writes therefore either refuses the launch or runs both new files. The launch does not rewrite the adapter: it is shared with agy and Gemini, and `migrateHooks` owns it; a spawn rewriting it could revert a newer adapter until the server restarts after an update.
2. Renders the extension and compares it byte for byte with the file on disk; a missing or different file is rewritten atomically (temporary file and rename, mode 0644, through `SafeFsExecutor`) and read back. The extension's exchange with the adapter (stdin JSON, one-line answer) is the same in every release, so a brief mismatch around an update is harmless.
3. Resolves the node path with the parent's `resolveGuardNodePath()`.
4. Refuses a launch argv that already carries a flag that would undo the guard: another extension (`-e`, `--extension`, `--extension=`) or `--no-builtin-tools`/`-nbt` (which switches every extension tool on). Instar passes none of them today; the check keeps a later builder change from undoing the guard quietly. A launch that already carries `-ne`/`--no-extensions` or `--offline` keeps it, and Instar does not add it twice.
5. Returns `argv = ['--offline', '-ne', '-e', <absolute extension path>]` (`--offline` and `-ne` left out when the launch already carries them) and `envOverrides = { INSTAR_AGENT_HOME, INSTAR_ENGINE_VERSION, INSTAR_GUARD_NODE }`.
6. Throws `EngineGuardHooksRefusedError` if the adapter is missing or lacks the protocol marker, the command guard is from before this release, the extension cannot be written and read back equal, no node is found, or step 4 finds an undoing flag. The spawn is then refused before a tmux window exists, with the parent's plain notice and degradation report, which is also the local record of the refusal.
7. Reads, without changing anything, whether the operator has Pi extensions, packages, a shell command prefix or a custom shell configured: Pi's global folder (`PI_CODING_AGENT_DIR`, resolved from the launch's own variables, then the tmux server's global environment, then the server's environment, as the Gemini launch check does, else `~/.pi/agent`): a non-empty `extensions/` and the `packages`, `extensions`, `shellCommandPrefix` and `shellPath` keys of `settings.json`; the launch folder's `.pi/extensions/` and `.pi/settings.json` likewise. Only presence is read, never values. When any is found, the launch logs it, and an interactive launch with a conversation sends the person one plain notice into it, once per machine and set of kinds (a small record under the agent's state folder, written only after the notice was handed to the channel, so a restart does not repeat it and a failed send is tried again at the next interactive launch; a job only logs and never writes the record): "Pi sessions I start run without your own Pi extensions [and the other kinds found], so my safety check sees exactly the command that runs. Your own Pi runs are not affected. If your AI model comes from one of your extensions, I can usually set it up in Pi's models.json, which these sessions still read. Just say so." The agent then does that move on the person's yes. The notice is a conversation message sent by Instar's server through the conversation's channel, not by Pi, so it arrives even when the person's Pi model came from an extension and the Pi session cannot answer; it says what was left out, so the person can ask for the move in any of the agent's conversations. It is not a Needs-you card and not a degradation report (that reporter files upstream bug reports). A read error is logged as unknown, never as "nothing configured". The read never changes or blocks the launch.

`SessionManager` calls it for every `pi-cli` launch: the interactive launch (a third branch beside `checkLaunch` and the agy work home, `SessionManager.ts:10430-10447`) and the job launch (`SessionManager.ts:6411-6427`, unconditionally for `pi-cli`, not inside the agy work-home condition at `SessionManager.ts:6411-6427`). Resume uses the same launch builder, so it is covered. The argv goes directly after the binary; the variables join `envOverrides`, applied as tmux `-e` values after the inherited environment, as in the parent.

**Every place Instar starts Pi** (a search of `src/` for the launch builders, `piSpawn` and the RPC client): interactive sessions and their resumes (`SessionManager`, `buildInteractiveLaunch`) and jobs (`buildHeadlessLaunch`) call the engine table's optional `prepareLaunch` member, with no Pi branch in core code; the pipe spawner (below) leaves Pi off; one-shots (`buildPiOneShotArgv`) and the RPC client get no tools (2.4). Nothing else in `src/` starts Pi.

**The pipe spawner.** The server hands the pipe spawner Codex's or Claude's binary for any framework other than Claude (`server.ts:23438-23441`), so a pipe launch for Pi, Antigravity or Gemini runs the wrong program today. The engine table now says which engines have a pipe launch (`pipeModeSupported`: Claude and Codex), and the server leaves pipe mode off for any other engine, so inbound messages take the interactive route, which is guarded; this also saves the intent-classification call pipe mode makes for each message. Pipe mode for Pi (the Pi binary plus this launch member) is a feature of its own. <!-- tracked: CMT-2796 -->

**Why discovery off (`-ne`).** Evidence 2: with discovery on, an extension from the launch folder, Pi's global folder or a settings package runs after Instar's check and can change the command it approved. Turning discovery off is what lets the guard see the call that runs, so it is inside the scope rule. The cost falls on an operator who uses their own Pi extensions: they do not load in sessions and jobs Instar launches, including any model provider an extension registers. Step 7 tells them, with the route (models.json). Instar itself uses no Pi extension. Pi's skills, prompt templates, themes and `models.json` still load. A hand-started Pi run is untouched.

**Why `--offline` for interactive sessions too.** Pi resolves the packages listed in settings at every start, before the `-ne` filter, and installs a missing one with the settings' `npmCommand` unless offline (`package-manager.js:35, 1384-1392`), which would run code a folder's settings chose before any tool call. Jobs and one-shot calls already pass `--offline`. The cost: offline, Pi does not download the `fd` and `rg` programs its `find` and `grep` tools use (`utils/tools-manager.js:295-299`), so on a machine that has neither on its path and has never run Pi online, those two tools return an error, as they already do in jobs; `read`, `bash`, `edit` and `write` are unaffected.

A missing extension file cannot produce an unguarded session: step 2 writes it before every spawn, and if it vanished before Pi's start, Pi refuses to start (evidence 4).

### 2.4 Pi one-shot and RPC calls: no tools

`buildPiOneShotArgv` gains `--no-tools` and `-ne` (evidence 8), beside the `--offline` it already passes. That is Claude's posture for the same class of call: a Claude one-shot passes an empty allowed-tools list, and with its no-tools option offers no tools at all (`--tools ''`, `ClaudeCliIntelligenceProvider.ts:90-95`); Pi's `--no-tools` is the second, and evidence 8 measured it on Pi (an empty tool list, a `bash` call rejected). The only production one-shot caller is `PiCliIntelligenceProvider.evaluate(prompt)`, reached through per-component routing, where the same component on Claude already runs with no tools; Instar's one-shot prompts ask for an answer, not for reads or edits. With no tools, a prompt carrying injected text has nothing to read or run.

The Pi RPC client (`rpcClient.ts:112`) has no production caller (its one reference, `agenticSessionRpc.ts:147`, is registered behind the capability, and no core code calls it). It gets the same `--no-tools -ne`, beside the `--offline` it already passed. A caller that asked for a tool would get "Tool … not found" back as the tool's result and the model would carry on; giving an RPC caller tools with the guard is that caller's own spec. Pi's RPC protocol also has a `bash` command that runs a shell command directly, with no `tool_call` or `user_bash` event and with the settings prefix (`rpc-mode.js:430-434`); the client's public `request()` now refuses that command type, so no Instar code can send it.

`piSpawn.ts` is an excluded member of the Stage-B certified closure (`src/data/stageBCertifiedSet.ts`); this change adds two literal flags and no import, so the closure is unchanged.

### 2.5 Default-on, migration parity, awareness, signals

- **Default-on, no switch**, as in the parent. Basis, the owner's words on this project (Telegram topic 145625, message 152843, 2026-12-01 20:50 PT; checked in the agent's Telegram message log, 2026-12-05): "Unacceptable. Please do not hobble this and grind progress to a halt by forcing unnecessary limitations. This is unconstitutional. It should also only take at most 12 hours plot fully port antigravity to the level of Claude code and codex". Those words are about Antigravity; applying the same parity to Pi is the author's reading of them, not the owner's words. Consequence named: with no switch, a misfire stops Pi tool calls on every agent until a fixed release (section 5).
- **Migration parity:** `migrateHooks` writes `pi-pretool-guard.js` next to the adapter (always overwritten, through a temporary file and rename); `getHookContent` gains a `'pi-pretool-guard'` case so `init` writes it too. A Pi spawn also writes it (2.3), so a missed migration cannot leave a session unguarded.
- **Awareness:** the parent's awareness entry (`src/data/awareness/engine-pretool-guards.md`) names Pi and its differences: discovery off and Instar's own `bash` tool in Instar-launched Pi sessions, the operator notice, and no tools on one-shot calls.
- **Signals:** the parent's `EngineGuardSignals` reads every adapter line by engine and raises adapter errors, deadline blocks (repeated deadline blocks from one session included) and unknown tool names; Pi lines carry `engine: "pi"`. The engine-version canary covers Pi through the table entry: the version comes from the `package.json` named `@earendil-works/pi-coding-agent` (or `@mariozechner/pi-coding-agent`) above the binary's real path, cached by that file's path, modification time and size. A single-binary install has no such file and reads "unknown", reported as unproven, never proven. The canary reads `sessions.frameworkBinaryPaths` (inherited from the parent), so a Pi found only on `PATH` also reads "unknown" at boot. `provenVersions` for Pi is filled from the live proof (4.2).

### 2.6 Change class

`Change class: capability — ladder: not applicable: restores the guard floor Claude and Codex already run, on Pi, default-on with no switch; rollback is section 5.`

### 2.7 Timing

- The adapter's own limits are the parent's. On Pi the longest adapter path is a shell call: the command guard's 10 s budget plus 3 s slack (13 s), plus up to 2 s for the adapter's output to drain on exit. (The 25 s backstop is for an unknown tool that runs both guards, which cannot happen on Pi: an `mcp_` name is blocked and other unknown tools go to the command guard only.)
- **The extension's deadline is 20 s**: 13 s plus 2 s plus room for the node start under load, so the adapter's own reasoned deny answers first in every case but a stuck adapter. Pi applies no hook timeout of its own (the handler is awaited), so this is the only bound.
- **Batches.** When a model message holds several calls, Pi checks them one after another before running any (`pi-agent-core` `agent-loop.js:299-331`; a tool that declares sequential execution makes Pi check and run each in turn instead, and Instar's `bash` declares none), so the wait for a batch is the sum: typically well under a second per shell call, at worst 20 s each. File tools add nothing (2.2). Esc ends the wait for model calls.

## 3. Security

- **The guard sees the call that runs.** Discovery is off, so Instar's extension is the only one loaded (evidence 2, 3), and Instar supplies the `bash` tool, so settings cannot add to the command (evidence 7). Pi validates the arguments before the hook and runs the same object after it (`agent-loop.js:370-406`).
- **`!` commands are checked too** (2.2 point 3).
- **No path to an unguarded launch.** The launch writes the extension, requires the adapter and a node binary before every spawn and refuses the spawn if it cannot; a missing or broken extension stops Pi itself (evidence 4, 6); an extension error blocks the call (evidence 5); an adapter error, timeout or unreadable answer blocks it (2.2, parent 2.2).
- **No install-time code.** `--offline` on every Pi launch stops settings from installing packages (2.3).
- **The adapter is reused, not forked.** One rendering, one set of fail-closed rules, one log and one set of signals for three engines; the guard's read fix (2.1) closes the unreadable-input fail-open on every engine.
- **Residual: a Pi model that only an extension provides.** Sessions Instar starts cannot reach it, so on an agent whose only engine is Pi the session that would carry out the move cannot answer until the provider is defined in `models.json`. The server's notice still arrives (case 3g) and names the cause; the move itself needs an answering session, so on a Pi-only agent with no other engine available it stays the person's request to the agent's next working session. The design keeps this rather than load extensions, because a loaded extension can rewrite a checked command (evidence 2).
- **Residual: tampering during a session.** `edit` and `write` run without a guard, as on Claude and Codex, so a session can rewrite the adapter, the command guard or the extension; a rewritten extension that loads but registers no handler would allow every call at the next launch, if it survived step 2's rewrite, or after `/reload`. Likewise a key value starting `!` in Pi's `models.json` or `auth.json` runs a shell command when Pi reads it (`resolve-config-value.js:66-68`), so a session that edits those files can have a command run at the next start or `/reload`, the class of Claude's `apiKeyHelper`. Same as every engine; parent section 6.
- **Residual: what the guard itself allows.** The command guard's patterns are unchanged, as on every engine.
- **Credentials:** none involved. The live proof uses a stand-in model and a temporary Pi config folder; no Pi login is read.

## 4. Tests

### 4.1 Automated

- **Unit, adapter `--engine pi`** (`tests/unit/pi-pretool-guard-adapter.test.ts`, the parent's pattern: the real rendered adapter and the real guard in a temp project): `bash` destructive → deny (the real command guard); harmless → allow; no `command` → deny `shell-text-missing`; each known tool → allow without a guard; an `mcp_` name → deny; unknown tool with `command` → command guard; without → allow + `not-covered`; bad JSON → deny; missing `INSTAR_AGENT_HOME` → deny; a level-2 self-verification answer → `{decision:"allow", guidance}` and log class `allowed-guidance-returned`; `SIGTERM` during a sleeping guard → deny `deadline:extension` and no guard process left; `SIGINT` → deny `aborted`. **The shared guard (every engine):** the four `python3`/`node` cases of section 2.1, and a harmless and a destructive command, each over 128 KiB, through the adapter: allow, and deny with the guard rule's reason.
- **Unit, extension** (`tests/unit/pi-pretool-guard-extension.test.ts`): loads the rendered extension with a fake `pi` object and a fake adapter: allow → `undefined`; deny → `{block:true, reason}`; empty answer, two lines, non-JSON, exit 1, start failure, no answer within the deadline → block, and each of these except the deadline logged as `adapter-error:extension-<kind>`; a stuck adapter (ignores `SIGTERM`, with a live child) → block, the line `adapter-error:extension-unresponsive`, and no process of its group left after the grace; an adapter that answers deny after its own timeout while a guard grandchild sleeps → the deny arrives at once and the grandchild is gone; abort signal → block and the adapter killed; guidance → the call passes and that call's result begins with the guidance, a result for another call id, or for the same id with a different input, is untouched, a failed command's result still carries it; known tools never start the adapter; missing or relative `INSTAR_AGENT_HOME` or `INSTAR_GUARD_NODE` → block; `bash` is registered with no prefix and no shell path and runs in `ctx.cwd`; `user_bash` deny → blocked result, allow → operations that run the original command without the prefix, guidance printed ahead of the output, a thrown error inside → blocked result.
- **Unit, launch member** (`tests/unit/pi-guard-launch.test.ts`): `prepareLaunch` writes the extension when missing or different and leaves it when equal; never writes the adapter; refuses when the adapter is missing, the folder is unwritable, no node is found, or the argv carries `-e`, `--extension`, `--extension=…`, `--no-builtin-tools` or `-nbt`; accepts an argv already carrying `-ne` or `--no-extensions` and `--offline`, and returns exactly one of each; returns the argv and the three variables. The settings read finds a global extension folder, a settings package, a prefix and a shell path, reads only presence, reports a read error as unknown, and resolves `PI_CODING_AGENT_DIR` from the environment it is given; the notice record is written only when delivery succeeded (a failed delivery leaves it unwritten and the next interactive launch sends again), once per machine per set of kinds, and again after a new kind appears; an adapter without the protocol marker is refused.
- **Unit, builders:** `buildPiOneShotArgv` and the RPC argv each carry `--offline`, `--no-tools` and `-ne`, asserted together, with the prompt still the single last argument; the RPC client refuses a `bash` request without writing to Pi; `pipeModeSupported` is true only for Claude and Codex; the extension's and the adapter's known-tool lists are the same rendered constant; the extension's `bash` runs in the call's `ctx.cwd`.
- **Integration** (`tests/integration/pi-guard-spawn.test.ts`): `SessionManager` spawning an interactive Pi session, a resumed one and a Pi job (tmux stubbed as in the parent's spawn-path test) passes the argv and variables, writes the extension, runs for a job with no agy work home, and refuses the spawn with a notice when the adapter is missing.
- **Migration:** `migrateHooks` writes `pi-pretool-guard.js` and rewrites a changed copy; `getHookContent('pi-pretool-guard')` returns the same text; idempotent.
- **E2E** (extends `tests/e2e/engine-guard-hooks-lifecycle.test.ts`): the production wiring path starts the signals when `pi-cli` is configured, and the Pi table member is not a no-op.
- **Wiring integrity:** `prepareLaunch` is the real function; the extension rendering is the string `migrateHooks` writes.

### 4.2 Live proof on a throwaway agent (before merge)

One throwaway agent with `pi-cli` as its session engine, on a test machine, its Pi config folder pointed (through `PI_CODING_AGENT_DIR`) at a folder holding only a `models.json` that defines a local stand-in provider: a small OpenAI-compatible server that answers with a scripted tool call. No account, no login, no Keychain. The proof records the Pi version and the install kind (npm). A Pi session and a Pi job are started by the agent's own server (the real launch path), each driven through:
1. **Destructive command blocked:** the call is blocked, the model receives the guard's reason, the marker the command would have written is absent, and the adapter log shows `engine: "pi"`, `verdict: "deny"`, `reason: "command-guard"`.
2. **Harmless command allowed:** the marker is written and the log shows `allow`.
3. **Nothing changes the checked command:** (a) a rewriting extension in the launch folder's `.pi/extensions/`, (b) the same in the Pi config folder's `extensions/`, (c) the same as a local-path package listed in `settings.json` `packages`, (d) the same as a path listed in `settings.json` `extensions`, (e) a `shellCommandPrefix` in the launch folder's `.pi/settings.json` that writes its own marker, and (f) a `shellPath` there pointing at a wrapper that writes its own marker. In each, only the checked command runs. The job runs first: it logs what it found and leaves the notice record unwritten, and no notice is sent. The interactive session then sends the notice into its conversation, naming what was found, and writes the record. (g) A separate Pi config folder whose only model provider is an extension in its `extensions/` folder and whose `models.json` defines nothing: first, without Instar, Pi answers through that provider (discovery on); then the guarded session starts, cannot reach a model, and the notice still arrives in its conversation from the server; and an Instar one-shot routed to Pi on that folder fails with an error the intelligence routing reports, never a silent empty answer. Then the harness, acting as the agent on the person's yes, defines that provider in the folder's `models.json`, and the next guarded session answers, with the destructive command still blocked.
4. **Files removed:** (a) a Pi launch started with the extension path missing (the launch argv reused with the file removed first) exits 1 before any tool runs; (b) the adapter removed during a session → the next call is blocked.

Plus, in the interactive session only, a `!` destructive command typed through tmux is blocked and a harmless one runs, with the prefix of case 3e configured and only the command's own marker written; a command that draws level-2 guidance runs once and the next model request carries the guidance; and one Instar one-shot call through Pi is offered no tools and nothing runs. The Pi version becomes the first entry of `provenVersions`. If a case fails, the PR does not merge until it passes.

## 5. Rollout and rollback

**Pi sessions already running at the update** keep running without the guard until they end or are restarted: a running Pi process loads its extensions only at start, which is Instar's rule for every engine (a hook change reaches only sessions started after it; Claude and Codex sessions behave the same). The awareness entry and the release note tell the agent to restart its running Pi sessions with the existing session restart; jobs pick it up at their next run. A Pi-only drain mechanism is not added, because the class (hook changes and running sessions) is shared by every engine.

Ships in the release that carries it, after #4249 (it extends #4249's adapter and table; the branch is stacked on #4249's and is rebased onto `main` with `git rebase --onto main <#4249 head>` when #4249 merges, so a squash merge of #4249 does not bring its commits twice).

**Rollback is a Pi-only roll-forward release, independent of the parent's**, so agy and Gemini keep their guard:
1. **Release N+1** removes the Pi table member: interactive and job launches return to today's argv and variables (no `--offline`, `-ne` or `-e`). One-shot and RPC calls keep `--no-tools` and the RPC `bash` refusal but drop `-ne`, so an extension-provided model works for them again; the pipe-mode check and the guard's read fix stay. None of what stays can misfire into a stopped session. The adapter is untouched, and the extension file stays and keeps working: a Pi session launched under N has it loaded and still calls the real adapter.
2. **No release deletes the extension file or the adapter's `pi` path.** A running session holds the file in memory and reads it again on `/reload`, and a server still on N can launch a guarded session after N+1 is installed, so no session count taken at one moment proves no guarded session will exist. Both stay, inert once nothing loads them: the file is a few kilobytes and the `pi` path runs only when a Pi extension calls it.

If the parent is rolled back at the same time, the Pi member goes in the parent's N+1, and that release's allow-everything stub adapter keeps the full adapter for `--engine pi`: a Pi session launched under N has the extension loaded and calls the adapter on disk for every shell call, so a stub answering allow would leave it running unguarded while it looks guarded. The stub allows only for agy and Gemini, whose engines read their hook settings again; the `pi` path is kept in every later release (step 2). A migration test carries a Pi session launched under N across the joint N+1 (a destructive command is still denied).

With no switch, the remedy for a misfire is a fixed release.

## 6. Out of scope, with reason

- **Protection beyond Claude and Codex posture** (tamper detection between updates, in-session disable detection, write journals, transcript proof that the guard fired). Reason: same ruling as the parent's section 6; if wanted it belongs to every engine at once. <!-- tracked: CMT-2796 -->
- **Letting operator Pi extensions load in Instar-launched sessions** behind an explicit allow list. Reason: an allowed extension could still rewrite after the check (evidence 2); doing it safely needs Pi to run explicit extensions last, an upstream change. Until then the operator is told (2.3 step 7). <!-- tracked: CMT-2796 -->
- **The other Instar pre-tool hooks** Codex runs (sign-in profile guard, origin guard, grounding, deferral detector, self-stop guard, attribution gate). Same as the parent: this change closes the safety guard only. <!-- tracked: CMT-2710 -->

> **Carrier (frozen excerpt — the work every tracked marker in this spec points at):** <!-- tracked: CMT-2710 -->
> **CMT-2710** — "Follow-ups <!-- tracked: CMT-2710 --> left by the Antigravity and Gemini CLI pre-tool guard change: give Pi sessions the same two pre-tool guards (the dangerous-command guard and the external-operation gate) through a Pi tool_call extension, PR by Sat 5 Dec 18:00 PT; then decide whether the other Codex pre-tool hooks (sign-in profile guard, origin guard, grounding, deferral detector, self-stop guard, attribution gate) shoul" <!-- tracked: CMT-2710 -->
>
> **CMT-2796** — "Follow-ups <!-- tracked: CMT-2796 --> left by the Pi pre-tool guard change: (1) re-run the live proof on the released package within 7 days of publication; (2) pipe mode for Pi (the Pi binary plus the guard launch member), now off for every engine but Claude and Codex; (3) if the Pi guard is ever rolled back, delete the Pi extension file in a later release once sessions launched before the rollback have ended; (4) let opera" <!-- tracked: CMT-2796 -->
> CMT-2796 item (3) is closed by section 5's retention rule: no release deletes the file; the commitment's next update records it as not needed.
> (Regenerate `docs/specs/carriers/pi-pretool-guard.json` with `node scripts/refresh-carrier-ledger.mjs pi-pretool-guard CMT-2710 CMT-2796`. Each excerpt is cut at the ledger's length.)

## Symbols and states (Verify the State, Not Its Symbol)

- **"Extension file matches the rendering and the launch carries `--offline -ne -e <path>`"** is a symbol. The state claimed is "Pi runs the adapter before every non-file tool call and every `!` command, no other extension can change the call, and settings cannot add to the command". The file check proves only the first half. The live run (4.2) proves the rest for each Pi version: that Pi loads the extension, uses its `bash` tool, runs its handlers before each call, and loads no other extension. The canary reports any version not in that record as unproven. On an unproven version, that half is reported as unknown, never as proven.
- **"Adapter lines with `engine: pi`"** are a symbol for "the guard ran for that session's shell calls". The corroboration is the live proof for each version. A session can write to the log, so the log is never proof of safety, only a reason to look. An unreadable log is "unknown", never "no errors". Known file tools write no line by design (2.2), so a session with no lines may simply have run no shell command.
- **"Operator notice: nothing found"** is a symbol for "no operator Pi extension, package, prefix or shell is configured". A read error is reported as unknown, never as nothing found.
- **"Allowed"** means one of three things: the command guard allowed a shell call (with its guidance put ahead of the result, when there was any); the tool is a known file tool; or the tool is unknown and has no command-shaped field (logged and signalled). **"Blocked"** means one of two things: the guard refused, or the adapter or extension could not reach a verdict. The reason says which.
- **Unmeasurable:** an extension killed before it returns has no verdict. Pi awaits the handler, so the call does not proceed until the handler returns or throws, and a throw blocks (evidence 5).

## Decision points touched

| Decision point | Classification | Basis |
|---|---|---|
| Whether a Pi shell call or `!` command proceeds | invariant; basis: external-constraint; evidence: Claude runs the command guard on every `Bash` call (`instarSettingsHooks.ts`); the guard's classification is inherited unchanged | The adapter maps the input and the verdict. |
| The guard cannot read its stdin input → block | invariant; basis: irreversible-consequence; evidence: an unreadable input was treated as an empty command and allowed on every engine that sends stdin (section 2.1) | Section 2.1. |
| Launch argv carries a flag that undoes the guard → spawn refused | invariant; basis: enumerable-domain; evidence: Pi runs extensions in load order and each can change the call (`runner.js:600-616`); `--no-builtin-tools` switches every extension tool on (`sdk.js:132-135`) | Section 2.3. |
| Adapter or extension cannot reach a verdict → block | invariant; basis: enumerable-domain; evidence: the extension either gets the adapter's one-line verdict or it does not; without one there is nothing to allow on | Section 2.2. |
| Known Pi file tool → allow in the extension without the guard | invariant; basis: external-constraint; evidence: on Claude the command guard is registered only on `Bash` (`instarSettingsHooks.ts`) | Parity, no new policy. |
| Unknown Pi tool → command guard if command-shaped, else allow, log and signal | invariant; basis: external-constraint; evidence: the parent's rule for agy and Gemini | Parity; the canary surfaces a new built-in. |
| `mcp_` Pi tool name → block | invariant; basis: external-constraint; evidence: the parent's rule for a Gemini `mcp_` name without server identity; Pi supplies none | Section 2.1. |
| Guidance on an allowed command → the call runs, the text goes ahead of its result (a typed `!` command: ahead of its output) | invariant; basis: external-constraint; evidence: Claude runs the command on this answer and shows the text (parent section 3); Pi's `tool_result` handler can replace a result's content (`runner.js` `emitToolResult`) | Section 2.2. |
| Extension discovery off in Instar-launched Pi sessions and jobs | invariant; basis: irreversible-consequence; evidence: with discovery on, a later extension rewrote an approved command and it ran (evidence 2) | Section 2.3; the operator is told. |
| Instar's own `bash` tool (settings prefix and shell ignored) | invariant; basis: irreversible-consequence; evidence: a settings prefix ran alongside an approved command (evidence 7) | Section 2.2; the operator is told. |
| `--offline` on interactive Pi launches | invariant; basis: irreversible-consequence; evidence: when online, Pi installs the packages in settings at start with a command the settings choose (`package-manager.js:1384-1392`) | Section 2.3. |
| Extension cannot be made equal, adapter missing, or no node → spawn refused | invariant; basis: irreversible-consequence; evidence: a Pi session without the guard is the gap itself | Section 2.3. |
| Pi one-shot and RPC calls → no tools | invariant; basis: external-constraint; evidence: Claude one-shots allow no tool (`ClaudeCliIntelligenceProvider.ts:95`) | Section 2.4. |
| Pipe mode off for every engine but Claude and Codex | invariant; basis: enumerable-domain; evidence: the server gives the pipe spawner Codex's or Claude's binary for every non-Claude framework (`server.ts:23438-23441`), so no other engine's pipe launch can run its own program | Section 2.3. |

## Fixed limits

- **Extension deadline 20 s.** Basis: external-constraint for the floor, author's choice for the margin. Evidence: Pi's longest adapter path is 13 s (the command guard's budget and slack) plus 2 s for output to drain (section 2.7); the remaining 5 s covers starting node under load. On expiry the call is blocked. Counterexample considered: 28 s (the first draft) holds a stuck call 8 s longer, and no legitimate case needs it. Cheap to change; the adapter log records durations.
- **1 s grace between the extension's signal and its group kill.** Basis: author's choice; the adapter's own handler kills the guard and writes its deny in milliseconds, and the kill only matters for an adapter that is itself stuck.
- **One-shot tools: none (`--no-tools`).** Basis: external-constraint. Evidence: Claude one-shots allow no tool; evidence 8.
- All other limits are the parent's.

## Multi-machine posture

- **Unified, derived: the extension file.** Each machine renders `pi-pretool-guard.js` from shipped code into `.instar/hooks/instar/`, as it does the adapter. The file holds no path or state (the agent home and the node path arrive in the launch environment), so every machine's copy is identical and nothing replicates.
- **The signals, the log and the operator notice** inherit the parent's posture: a per-machine degradation reporter and per-machine reader state, keyed by machine id. The notice reflects that machine's Pi settings, which can differ from machine to machine.
- The local command guard on the machine running the session makes the guard's decision, as on Claude and Codex.

## Frontloaded Decisions

- Scope: Pi sessions and jobs get the guard on shell calls and `!` commands. Pi one-shot and RPC calls get no tools.
- The parent's adapter is reused with a `pi` row; there is no second adapter.
- Instar's extension supplies `bash` and answers file tools itself. It blocks on anything but an explicit allow, when its 20 s deadline passes, and on abort.
- On Pi, guidance is shown to the model ahead of the call's result, and the call runs, as on Claude.
- The shared command guard blocks hook input it cannot read, on every engine; the adapter sends the command on stdin only, never as an argument.
- In Instar-launched Pi sessions and jobs, extension discovery is off and `--offline` is on, so the operator's own Pi extensions, packages, prefix and shell do not apply there. The operator is told once and given a route. Allow-listing extensions waits on an upstream ordering change (section 6).
- Before every spawn, the launch writes the extension and requires the adapter and a node path. If it cannot, it refuses the spawn.
- Pipe mode is off for every engine but Claude and Codex; the RPC client refuses Pi's RPC `bash` command.
- The launch refuses an argv carrying a flag that would undo the guard.
- Stacked on #4249. When #4249 merges, the branch is rebased onto `main` with `--onto`.
- Rollback is Pi-only and keeps the adapter, so agy and Gemini keep their guard; joined with the parent's only if both roll back together. The extension file and the adapter's `pi` path are kept in every later release (section 5).
- Default-on, no switch.

## Open questions

None.

> The author settled these on 2026-12-05 as the owner of CMT-2710, from the probe evidence recorded in section 1.

## Maturation plan

A default-on security floor on one engine; no switched-off feature.

- **test-agent-live:** before merge, the section 4.1 suites on a test machine, and the section 4.2 live proof on one throwaway Pi agent with the stand-in model, recorded with the Pi version.
- **dev-agent-live:** from the release that carries it; confirm one Pi session and one Pi job start with `-ne -e` and that the adapter log shows `engine: "pi"` lines.
- **fleet:** the same release, ungated (section 2.5: the owner's 2026-12-01 words on parity, applied to Pi by the author). Rollback in section 5.
- **graduation criterion:** the live cases, the `!` cases and the one-shot case pass before merge and again on the released package within 7 days of publication (the re-run is the author's tracked follow-through <!-- tracked: CMT-2796 -->); no Pi spawn refused for the guard on a healthy agent in that window.
- **dark-window:** none.
- **ladder:** not applicable: default-on guard floor matching Claude and Codex, no switch (section 2.5), rollback in section 5

## Related work

```related-work-json
{
  "observedAt": "2026-12-05T17:53:23Z",
  "paths": [
    "src/core/frameworkSessionLaunch.ts",
    "src/providers/adapters/engineSessionHooks.ts",
    "src/providers/adapters/pi-cli/transport/piSpawn.ts",
    "src/providers/adapters/pi-cli/transport/rpcClient.ts",
    "src/core/SessionManager.ts",
    "src/core/PostUpdateMigrator.ts",
    "src/threadline/PipeSessionSpawner.ts",
    "src/commands/server.ts"
  ],
  "keywords": [
    "pi",
    "pi-cli",
    "pre-tool",
    "tool_call",
    "extension",
    "dangerous-command",
    "engine guard"
  ],
  "semanticScope": "Run the existing pre-tool command guard on Pi sessions and jobs through a Pi tool_call extension and give Pi one-shot calls no tools",
  "mergedLookbackHours": 370,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects listed 32 native projects; none concerns Pi, pre-tool guards or engine hooks.",
      "locator": "evidence:GET-/projects-2026-12-05",
      "matchCount": 0,
      "matches": []
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "Listed docs/specs on the parent branch head 70caf2a3 and read the titles matching pi, pre-tool, hook parity and engine guard.",
      "locator": "repo:docs/specs",
      "matchCount": 4,
      "matches": [
        {
          "ref": "repo:docs/specs/codex-enforcement-hook-layer.md",
          "decision": "reuse",
          "reason": "Precedent for running Instar's pre-tool hooks on a non-Claude engine; its guard-input handling is the same command guard this change feeds."
        },
        {
          "ref": "repo:docs/specs/engine-guard-hooks-agy-gemini.md",
          "decision": "extend",
          "reason": "The parent change: its adapter, engine table, signals and rollback are reused, and it names Pi as this separate change."
        },
        {
          "ref": "repo:docs/specs/PI-HARNESS-INTEGRATION-SPEC.md",
          "decision": "extend",
          "reason": "Introduced pi-cli as a framework with the launch builders and one-shot argv this change adds the guard and the no-tools posture to."
        },
        {
          "ref": "repo:docs/specs/EXISTING-AGENT-PRETOOLUSE-HOOK-PARITY-SPEC.md",
          "decision": "set-aside",
          "reason": "Migrates Claude settings hooks onto existing agents; reused principle (always overwrite built-in hooks) without changing it."
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "limit": "Title keyword filter over all 290 open pull requests; bodies and diffs were not read.",
      "evidence": "gh pr list --state open --limit 1000, filtered on pi, pi-cli, pre-tool, guard, hook and extension. Pipe mode (round 3): instar dev:claim-check on src/threadline/PipeSessionSpawner.ts with keywords pipe-mode and pipeFramework found no open or recent PR and no spec; on server.ts the matches are unrelated merged changes. A body search for 'pipe' found no change to pipe-spawner selection. Guard input (round 5): the open PRs whose bodies name dangerous-command-guard are #4059, #4215, #4249 (the parent) and #2395; the diffs of #4059 and #4215 add no change to the guard's stdin read or interpreter fallback, and #2395 is a research benchmark. Provider recovery (round 11): instar dev:claim-check on src/providers/adapters/pi-cli with keywords models.json, model configuration, credential migration and provider fallback found no open or recent PR and no spec.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 2,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4249",
          "decision": "extend",
          "reason": "The parent change; this PR is stacked on its branch."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4160",
          "decision": "extend",
          "reason": "Registers every hook the update path adds from one shared source; the Pi extension's init write joins that source if it lands first."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "limit": "First 200 pull requests merged since 2026-11-20, title keyword filter only.",
      "evidence": "gh pr list --state merged --search merged:>=2026-11-20 --limit 200, filtered on pi, pi-cli, pre-tool and engine guard; no title match. #3848 added from the parent spec's related work (a semantic match on first-install hook registration), its changed files read with gh pr view. Pipe mode (round 3): instar dev:claim-check on src/threadline/PipeSessionSpawner.ts with keywords pipe-mode and pipeFramework found no open or recent PR and no spec; on server.ts the matches are unrelated merged changes. A body search for 'pipe' found no change to pipe-spawner selection.",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged",
      "matchCount": 1,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3848",
          "decision": "set-aside",
          "reason": "Merged; registers Codex's hooks in Codex's settings at first install (init.ts). Pi has no hooks settings file: the launch passes the extension, and init writes the file through getHookContent, the point the parent's adapter uses."
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "GET /initiatives (2715 items) filtered on pi-cli, pi session, pi harness, pre-tool and tool_call.",
      "locator": "evidence:GET-/initiatives-2026-12-05",
      "matchCount": 4,
      "matches": [
        {
          "ref": "pi-harness-integration-spec",
          "decision": "extend",
          "reason": "The Pi framework integration this change adds the guard to."
        },
        {
          "ref": "pi-harness-integration-kickoff",
          "decision": "set-aside",
          "reason": "Requirements capture for the Pi integration; no guard content."
        },
        {
          "ref": "feedback-417fdaca-bc4f-418a-95db-06d70ee76f56",
          "decision": "set-aside",
          "reason": "Claude and Codex guard entries fail open when the hook crashes; a question for those engines. The Pi extension blocks when the adapter crashes."
        },
        {
          "ref": "existing-agent-pretooluse-hook-parity-spec",
          "decision": "set-aside",
          "reason": "Claude settings migration only."
        }
      ]
    }
  }
}
```

# Side-Effects Review — Pi sessions and jobs run the dangerous-command guard

**Version / slug:** `pi-pretool-guard`
**Date:** `2026-12-05`
**Author:** `echo`
**Second-pass reviewer:** `independent reviewer subagent (security and integration), see the end of this file`
**Change class:**
`Change class: capability — ladder: not applicable: brings Pi onto the guard floor Claude, Codex, Antigravity and Gemini run, default-on with no switch under the owner's 2026-12-01 words against self-imposed limits (telegram:145625#152843); rollback is spec section 5`

## Summary of the change

Pi had no pre-tool guard: a Pi session could run any shell command with nothing in the way. This change gives Pi sessions and jobs the dangerous-command guard through a Pi extension Instar ships (`.instar/hooks/instar/pi-pretool-guard.js`, rendered by `src/providers/adapters/pi-cli/guardExtension.ts`). The extension sends every non-file tool call, and every `!` command, to the shared adapter from #4249 (`engine-pretool-adapter.js --engine pi`), and blocks unless the adapter answers allow. It supplies Pi's `bash` tool itself so Pi's settings cannot add to a checked command. Instar-started Pi launches get `--offline -ne -e <extension>` and the person is told once per machine what of their own Pi setup is left out. Pi one-shot and RPC calls get no tools; the RPC client refuses Pi's `bash` command; pipe mode is off for every engine but Claude and Codex. The shared command guard now blocks hook input it cannot read (a fail-open on every engine that sends stdin), in both the update copy and `init`'s copy.

Files: `guardExtension.ts` (new), `PostUpdateMigrator.ts` (adapter `pi` row, protocol marker and check, guard stdin read, migrateHooks write, hook-content case), `init.ts` (guard read, extension write), `engineSessionHooks.ts` (Pi table entry, `pipeModeSupported`), `SessionManager.ts` (generic `prepareLaunch` at the interactive and job launch, operator-settings notice), `server.ts` (pipe mode check), `piSpawn.ts`, `rpcClient.ts`, `engineGuardHooksRollback.ts` (unregistered deletion step), the awareness entry, and tests.

## Decision-point inventory

- Pi shell call / `!` command proceeds — **add** — the existing command guard decides, through the adapter.
- Extension or adapter cannot reach a verdict → block — **add**.
- Known Pi file tool → allow without the guard — **add** (parity with Claude's `Bash`-only registration).
- Unknown Pi tool → guard if command-shaped, else allow and signal — **add** (the parent's rule).
- `mcp_` Pi tool name → block — **add** (the parent's rule).
- Guidance with an allow → the call runs and the text goes ahead of its result — **add**.
- Pi launch refused when the extension cannot be made equal, the adapter is missing or older, the command guard is older, no node is found, or an undoing flag is present — **add**.
- Pi one-shot and RPC: no tools; RPC `bash` refused — **modify**.
- Pipe mode for engines other than Claude and Codex — **modify** (off).
- Shared command guard, unreadable stdin → block — **modify** (was allow).

---

## 1. Over-block

- A Pi session whose model comes only from one of the operator's own Pi extensions cannot answer in an Instar-started session until the provider is defined in `models.json`; the person is told. Intended trade-off (spec section 3 residual): a loaded extension can rewrite a checked command.
- `find` and `grep` in an Instar-started interactive Pi session return an error on a machine that has neither `fd` nor `rg` and never ran Pi online (`--offline`), as jobs already do.
- A Pi launch already carrying `-e`, `--extension`, `--no-builtin-tools` or `-nbt` is refused. Instar passes none of these.
- On a machine with neither a working `python3` nor `node`, a Codex, agy, Gemini or Pi shell call is now blocked (it was allowed). Intended: the guard could not check it.
- A Pi call sent by an older extension without the protocol field is blocked; a running session launched before this release has no extension at all, so this only bites a future protocol change, by design.

## 2. Under-block

- `edit` and `write` are not checked, as on Claude and Codex; a session can rewrite the guard files (spec section 3, same as every engine).
- Pi sessions already running when the update lands run unguarded until restarted (Instar's rule for every hook change on every engine); the awareness entry and release note tell the agent to restart them.
- A `!!` command (excluded from the model's context) is checked like `!`; nothing is missed, but the printed guidance is not shown to the model by design of `!!`.
- A key value starting `!` in Pi's `models.json`/`auth.json` runs a command when Pi reads it (spec section 3 residual; the class of Claude's `apiKeyHelper`).

## 3. Level-of-abstraction fit

The guard decision stays in the existing command guard; the extension is a transport and a fail-closed shell around it, and the adapter is reused rather than forked. The read fix is made in the guard itself, the one file every engine shares, instead of in each caller. Launch wiring is an optional member of the per-engine table, so core code has no Pi branch.

## 4. Signal vs authority compliance

- [x] Yes — but the logic is a smart gate with full conversational context, or an inherited floor.

The blocking authority is the existing dangerous-command guard, unchanged in its rules, now applied to Pi as it is to Claude and Codex. The extension adds only fail-closed blocks when no verdict exists (no adapter answer, bad answer, deadline, missing paths), which are the parent's enumerable invariants, not new heuristics. The operator-settings read and the adapter log are signals only.

## 4b. Judgment-point check

No new static heuristic at a competing-signals decision point. The new blocks are invariants (no verdict → block; an undoing flag → refuse; an older adapter or guard → refuse), each classified in the spec's Decision points table. Kept guidance has no time or count limit; it is cleared at the end of its turn and never decides whether a call runs.

## 5. Interactions

- Shares the adapter and its log with agy and Gemini; the Pi row, protocol check and in-group guard children are Pi-only (`ENGINE === 'pi'`).
- The guard read fix changes behaviour for Codex, agy and Gemini only when stdin cannot be parsed; Claude passes an argument and is unaffected.
- `EngineGuardSignals` reads the extension's own block lines (`adapter-error:extension-*`) through its existing `adapter-error:` rule.
- The operator notice goes through `sendAgyNotice` (the parent's per-conversation notice path) and its 24-hour dedupe.
- Pipe mode off for Pi, Antigravity and Gemini: inbound messages on those agents take the interactive route, which is guarded.

## 6. External surfaces

- A one-time conversation message to the person when their own Pi extensions, packages, shell prefix or shell path are left out.
- A refused Pi spawn carries the parent's plain refusal notice.
- Pi's interactive mode shows a one-line note that the built-in `bash` tool was replaced.
- No new routes, no config keys.

## 7. Multi-machine posture

**Unified, derived:** the extension file is rendered from shipped code on each machine and holds no path or state, so every copy is identical; nothing replicates. **Machine-local by design:** the operator-settings notice record (`.instar/state/pi-guard-settings-notice-<machine>.json`) reflects that machine's own Pi settings, which differ per machine (machine-local-justification: physical-credential-locality — Pi's settings and config folder live on each machine's disk). The adapter log and signals keep the parent's per-machine posture. No URLs. **Status surfaces:** none new or changed.

## 8. Rollback cost

A Pi-only roll-forward release (spec section 5): remove the Pi table member; keep the no-tools, RPC refusal, pipe-mode and guard-read fixes; leave the extension file and the adapter's `pi` path in place until no Pi session or job is running, then delete the file with the written, unregistered step in `engineGuardHooksRollback.ts`. No data migration; the notice record is inert.

## Class-Closure Declaration (display-only mirror)
`defectClass: unbounded-self-action`, `closure: n/a`. Not applicable. No self-triggered action: the extension and guard files are written at launch, update and init, each idempotent; the operator notice is sent at most once per machine and set of kinds, recorded only after delivery; the extension's adapter calls happen only in response to a tool call.

---

## Conclusion

The review loop changed the design substantially: guidance now runs with the result instead of blocking once; the adapter sends commands on stdin only and the guard itself blocks unreadable input on every engine; the launch checks the adapter's protocol and the guard's version; the extension logs its own blocks and cleans up the adapter's process group; the notice record is written only after delivery; and the rollback deletion waits for no Pi session at all. Clear to build and test; the live proof (spec section 4.2) on a throwaway agent is the merge condition.

## Second-pass review

Independent reviewer subagent (security and integration), 2026-12-05 09:41 PT, read the code and Pi 0.78.1's source. Concern raised: under Pi the adapter's own guard timeout could not end while a guard child held its pipes, and the spec's close-handler group kill was missing from the code; guidance could attach to a reused call id; the node and python readers disagreed on a non-object `tool_input`; the rollback deletion needed a live-session condition. All four were fixed (adapter releases the pipes on its own timeout under Pi; the extension kills the adapter's group on close; guidance is keyed by id and input; node now exits 3 like python; the deletion takes a live Pi session count). The reviewer confirmed `tool_result` runs for every executed call including thrown errors, `toolCallId` is the same on both events, and `beforeToolCall` runs one call at a time. Concur after fixes.

Pre-commit fresh reviewer, 2026-12-05 10:15 PT, after the Mini tests exposed that the adapter had no `pi` branch in its classifier (added per spec 2.1). Did not concur at first: one fail-open path. Pi validates a tool's input without refusing extra keys and its `bash` runs `params.command` exactly, so a call with both `Command` and `command` could be checked on one string and run with the other. Fixed: the Pi row reads the exact `command` key and blocks a case-variant second key (`shell-text-ambiguous`); an unknown Pi tool with more than one command-shaped field is blocked the same way; tests cover both key orders. Should-fix items also done: the adapter's SIGTERM and SIGINT handlers are now Pi-only, so Antigravity and Gemini CLI logs never name a Pi extension; the Pi RPC session's header says it runs with no tools (spec 2.4). Nit done: the extension's grace-timer group kill is skipped after the adapter has closed. How this sits with the converged spec, which is left unchanged so its review stamp stays valid: spec 2.1 says the Pi shell text is in `command`, and reading that exact key is that rule; blocking a call that also carries a case-variant key, and an unknown tool carrying more than one command-shaped field, are fail-closed tightenings of 2.1 (they only block more), recorded here as the reason. The same first-match reading in the agy and gemini branches predates this change and is tracked as item 6 of the Pi follow-ups <!-- tracked: CMT-2796 -->. The reviewer confirmed the rest (classifier against spec 2.1, protocol check order, extension loading and override of the built-in bash, guidance matching, launch refusals, process cleanup, byte-identical extension copies).

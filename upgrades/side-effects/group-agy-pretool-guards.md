# Side-effects review: pre-tool guards for Antigravity

**Version / slug:** `group-agy-pretool-guards`

**Tier:** 2, with the converged spec `docs/specs/engine-guard-hooks-agy-gemini.md` (convergence report `docs/specs/reports/engine-guard-hooks-agy-gemini-convergence.md`). Security-sensitive: it adds a blocking check point on every tool call of one engine and refuses spawns it cannot guard.
- Scope: the Antigravity half of the approved design. The Gemini CLI half (its settings writer, launch-folder decision and launch check) was taken out on 2026-12-21 and ships as its own change, because its live proof has no free sign-in route yet. <!-- tracked: CMT-5634 -->
- Tests: run on a test machine on this exact tree before commit (spec section 4.1), then the live proof on a throwaway agent (section 4.2), which is the merge condition for the Antigravity tool table.

**Change class:** capability — ladder: not applicable: brings Antigravity onto the guard floor Claude and Codex run, default-on with no switch under the owner's 2026-12-01 no-phasing rule

## Related work

This replaces the Antigravity half of the open pull request #4249, which carried both engines. The design `docs/specs/engine-guard-hooks-agy-gemini.md` covers both and was simplified on 2026-12-21, at the owner's request that the checks follow the constitution and not hobble the agent. The Antigravity lane itself came with #4209.

## What changes
1. **`.instar/hooks/instar/engine-pretool-adapter.js`** (new built-in hook, literal `PostUpdateMigrator.getEnginePretoolAdapter()`): written by `migrateHooks` (atomic, 0755, always overwritten), by the hook-content switch, and by `init`'s `installHooks`. No `require` and no static import, so it runs under a CommonJS or ES-module `package.json`.
2. **`src/core/engineGuardHooks.ts`** (new, engine-neutral): paths, the typed refusal error, the durable node choice (`selectDurableNode`, moved from `commands/setup.ts` to `core/durableNode.ts` and re-exported unchanged).
3. **`src/providers/adapters/antigravity-cli/workHomeHooks.ts`** (new): the work-home hooks writer, which keeps other hooks (a file it cannot read is saved beside the new one), and the boot refresh.
4. **`src/providers/adapters/engineSessionHooks.ts`**: `ENGINE_PRETOOL_GUARDS`, the per-engine table. `SessionManager` calls only through it (no engine-name branch): the work-home writer at the job and interactive spawns, and one report per engine version the live proof does not cover. Gemini CLI has no entry, so its launches are unchanged.
5. **`src/commands/antigravityWiring.ts`**: the boot refresh also writes the hooks file.
6. **`workHomeMcp.ts`**: Antigravity creates `mcp_config.json` with zero bytes on its first start; that file now counts as "no servers". Before, Instar refused it as invalid, so a newly signed-in account got none of Instar's tool servers and was reported as drifted.
7. **`src/data/awareness/engine-pretool-guards.md`**: the awareness entry (the registry carries it to new and existing agents' instruction documents).
The adapter can also answer Gemini CLI's contract (`--engine gemini`). Its tests use it, and nothing installs it for Gemini.

New framework-id literals in core: none (engine-specific code is in the adapter folders). Ratchet baseline unchanged.

## 1. Over-block
- An Antigravity spawn is refused when no executable node exists or the agent's adapter file is missing.
- A guard that crashes, times out or exits oddly blocks that one call, where Claude lets it run. Kept because this engine runs with its own approvals off. A pull-request description helper that takes over 10 s is one way to meet it; the call can be retried.
- A shell or MCP step seen in the live run whose text, server or tool field is missing is blocked.
- The words of a workflow script are read by the command guard like a shell command, so a script that only mentions a destructive command can be refused, as a heredoc can on Claude.

## 2. Under-block
- An unknown tool that is neither shell- nor server-shaped runs unguarded and is logged (the same posture Claude and Codex have for non-shell, non-MCP tools).
- If the adapter file is removed while a session runs, the hook allows its calls until the next spawn, which refuses while the file is missing.
- Three Antigravity launches are not sessions or jobs and do not pass this spawn step: the credit verification (one fixed tiny prompt, in the work home), the setup wizard and the secret setup (each in its own fresh home).
- Gemini CLI interactive sessions still run without the two guards, as before this change. <!-- tracked: CMT-5634 -->
- If the adapter process is killed from outside before answering, the engine decides; see the live record below for what 1.5.21 does.
- A project's own pre-tool hook, or a plugin's, can change a command after the guards have read it (seen live). Claude has the same exposure. Refusing such a folder was tried and removed: it would have stopped ordinary projects.
- `notebook_execution` and `send_command_input` run unjudged when none of the expected text fields is present, because their real field names were never seen; the log names the tool.
- Text typed into a running command is judged piece by piece, and a script the agent first writes to a file is judged only by the command that runs it, as on Claude and Codex.
- A destructive command split into a list of words inside a script is not recognised by the shared command guard, on Claude as here. It is with that guard's owner.
- In-session hook disable, mid-session hook-file edits and tamper restore are not covered, as on Claude and Codex (spec section 6). <!-- tracked: CMT-5649 -->

## 3. Level-of-abstraction fit
The adapter only translates; the two existing guards and the server's gate keep every decision. Engine differences live in the per-engine table and the adapter folders; `SessionManager` is engine-neutral.

## 4. Signal vs authority
The blocking authority is the existing guards', unchanged. The adapter's own blocks are fail-closed on its own errors, not judgments. The log and the unproven-version report block nothing; the log sits in a folder sessions can write, so it is never treated as proof.

## 5. Interactions
- The work-home hooks file shares the existing MCP write lock. The settings drift gate does not read it.
- A refusal releases the Antigravity quota reservation first, as the not-signed-in refusals do.

## 6. External surfaces
- Files written: a 0600 `hooks.json` in Instar's own Antigravity work homes; the adapter's metadata-only log (`.instar/logs/engine-pretool-adapter.jsonl`, 5 MB, one older file kept).
- Depends on engine behaviour recorded for Antigravity 1.5.21 in the live record below. Another version raises one "not yet proven" report and blocks nothing.

**Live record.** Antigravity 1.5.21 on 2026-12-21, a throwaway agent on a subscription, this change's own installer, writer and launch code: `docs/specs/reports/engine-guard-hooks-agy-live-proof-2026-12-21.md`. All four required cases passed; case 4 ran as a job only. A hook that exits non-zero, prints bad JSON, times out or crashes stops the tool. Helpers' own calls reach the hook. The run used an earlier, stricter version. Changed since, with automated tests and no live run: the tool table (`swarm` family and `notebook_execution` added, `schedule` back to unknown); the gate's withdrawn "show plan" answer; and the simplification, which lets a call run on any exit-0 advice unless the answer itself says no, stops blocking on guessed fields and on an ordinary `server` argument, keeps other hooks, and accepts a project folder with its own hook. The four cases are run again on the released package, before Antigravity is switched back on for the development agent. <!-- tracked: CMT-5649 -->

## 7. Multi-machine posture
Machine-local by design: each machine writes its own work homes and keeps its own log. The adapter file reaches every machine through the update path.

## 8. Rollback cost (spec section 5)
A plain revert leaves the hook entries in place, so rollback is a roll-forward:
1. **Next release:** replace the adapter literal with one that allows everything and remove the Antigravity writer calls. Every hook entry already written then allows every call, so sessions work without any cleanup.
2. **A later release:** delete the adapter file; the hook command allows when the file is missing. <!-- tracked: CMT-5649 -->
No data migration; no agent state repair beyond those steps.

## Seen before

- **Searched:** pull requests, specs and tests for pre-tool guards on Antigravity
- **Found:** #4249, open since 2026-12-04, which carried this for Antigravity and Gemini CLI together
- **Differs:** this is its Antigravity half on current main; it replaces that half and adds no second mechanism

## Second-pass review

**Reviewer:** a separate non-author reviewer. HOLD on 2026-12-21 on draft 31a44b2b, for one defect: two conversations refused for the same cause shared one notice key, so only the first was told. Fixed by putting the conversation in the key, with a two-conversation test. Its notes on this record and on the plain-language overview are folded in. Its merge condition, the live proof of spec section 4.2, is met by the live record above. A second separate non-author reviewer read the changed lines after the live run on 2026-12-21: PASS on draft 7399599f, one correction (the two tool lists) and five notes, all folded in; the same reviewer read those edits: PASS. The simplified version was read by that reviewer the same evening: HOLD for two points, both fixed. A hooks file Instar could not read was replaced without a copy, and no test held the hook's literal shape.

## Class-Closure Declaration (display-only mirror)
`defectClass: unbounded-self-action`, `closure: n/a`. Not applicable. No self-triggered action: the writes run at spawn and boot, each idempotent.

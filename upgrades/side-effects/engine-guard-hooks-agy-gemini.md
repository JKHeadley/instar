# Side-effects review: pre-tool guards for Antigravity and Gemini CLI

**Tier:** 2, with the converged spec `docs/specs/engine-guard-hooks-agy-gemini.md` (convergence report `docs/specs/reports/engine-guard-hooks-agy-gemini-convergence.md`). Security-sensitive: it adds a blocking check point on every tool call of two engines and refuses spawns it cannot guard.
- Size: about 1,900 lines of source across 4 new modules (core `engineGuardHooks.ts` and `durableNode.ts`, the agy work-home writer, the Gemini installer and launch check), the adapter literal in `PostUpdateMigrator`, the per-engine table, the signals reader, the unregistered rollback step, and small call-site changes in `SessionManager`, `antigravityWiring`, `admission`, `init` and `server`; 8 new test files.
- Tests: run on a test machine on this exact tree before commit (spec section 4.1), then the live proof on throwaway agents (section 4.2), which is the merge condition for the Antigravity tool table.

**Change class:** capability — ladder: not applicable: brings Antigravity and Gemini onto the guard floor Claude and Codex run, default-on with no switch under the owner's 2026-12-01 no-phasing rule; rollback is section 5.

## What changes
1. **`.instar/hooks/instar/engine-pretool-adapter.js`** (new built-in hook, literal `PostUpdateMigrator.getEnginePretoolAdapter()`): written by `migrateHooks` (atomic, 0755, always overwritten), by the hook-content switch, and by `init`'s `installHooks`. No `require` and no static import, so it runs under a CommonJS or ES-module `package.json`.
2. **`src/core/engineGuardHooks.ts`** (new, engine-neutral): paths, the typed refusal error, the durable node choice (`selectDurableNode`, moved from `commands/setup.ts` to `core/durableNode.ts` and re-exported unchanged), and the per-machine rollback record.
3. **`src/providers/adapters/antigravity-cli/workHomeHooks.ts`** (new): the work-home hooks writer, drift check and boot refresh; `admission.ts` adds the hooks file to `agyConfigDrift`.
4. **`src/providers/adapters/gemini-cli/geminiGuardHooks.ts`** (new): the merge-safe project settings writer, the launch-folder decision, the launch check over the four settings layers, and the engine version reader.
5. **`src/providers/adapters/engineSessionHooks.ts`**: `ENGINE_PRETOOL_GUARDS`, the per-engine table. `SessionManager` calls only through it (no engine-name branch): the work-home writer at the job and interactive spawns, the Gemini folder decision before the browser-profile check, the Gemini launch check where the trust seeders run, and the engine version variable.
6. **`src/commands/antigravityWiring.ts`**: the boot refresh and the drift repair handler also write the hooks file.
7. **`src/monitoring/EngineGuardSignals.ts`** + **`src/commands/engineGuardWiring.ts`**: the adapter-log reader and the version canary, started only when a guarded engine is configured.
8. **`src/providers/adapters/engineGuardHooksRollback.ts`**: the release-N+1 rollback step, written and tested, NOT registered.
9. **`src/data/awareness/engine-pretool-guards.md`**: the awareness entry (the registry carries it to new and existing agents' instruction documents).
10. **`src/providers/adapters/gemini-cli/capabilities.ts`**: the "hook return-contract UNKNOWN" note is replaced.

New framework-id literals in core: none (engine-specific code is in the adapter folders). Ratchet baseline unchanged.

## 1. Over-block
- A Gemini session asked to start in a folder outside the agent's own folders now starts in the agent home as a fresh session. Intended (Instar never trusts or writes a folder that is not the agent's own).
- A Gemini launch on a machine whose own settings switch hooks off, disable `instar-guards`, mark the folder not trusted, or (on an unproven version) enable environment redaction is refused. Intended: the operator's choice is never overridden, and an unguarded `--yolo` session is not started.
- An Antigravity spawn is refused when no executable node exists or the agent's adapter file is missing.
- Until the live proof replaces the documented-shape Antigravity tool table, an Antigravity tool the table names as a shell or MCP step but whose argument fields differ is blocked (fail closed). The merge condition removes this.

## 2. Under-block
- An unknown tool that is neither shell- nor server-shaped runs unguarded and is signalled (the same posture Claude and Codex have for non-shell, non-MCP tools).
- If the adapter process is killed from outside before answering, the engine decides (Gemini: the command's `|| exit 2` blocks unless the shell itself dies; Antigravity: recorded by the live proof). Same residual class as Claude.
- In-session hook disable, mid-session hook-file edits and tamper restore are not covered, as on Claude and Codex (spec section 6). <!-- tracked: CMT-2710 -->

## 3. Level-of-abstraction fit
The adapter only translates; the two existing guards and the server's gate keep every decision. Engine differences live in the per-engine table and the adapter folders; `SessionManager` is engine-neutral.

## 4. Signal vs authority
The blocking authority is the existing guards', unchanged. The adapter's own blocks are fail-closed on its own errors, not judgments. The log, the unknown-tool signals and the version canary are signals only and block nothing; the log sits in a folder sessions can write, so it is never treated as proof.

## 5. Interactions
- The work-home hooks file shares the existing MCP write lock; the drift gate's refusal is repaired by the same handler that now writes the file.
- The Gemini launch check runs after the existing trust seeders and before the tmux window, so a refusal never leaves a half-started window; its variables are applied after the `INSTAR_*` flags, so an inherited value cannot win.
- A refusal releases the Antigravity quota reservation first, as the not-signed-in refusals do.

## 6. External surfaces
- Files written: a 0600 `hooks.json` in Instar's own Antigravity work homes; the project `.gemini/settings.json` of a Gemini launch folder (merged), plus one line in that repository's local `info/exclude`; the per-machine rollback record. Never the user-level, system, trusted-folders or trusted-hooks files.
- Gemini shows its own first-seen project-hook warning once per folder.
- Depends on engine behaviour still UNVERIFIED (hooks firing under the no-approval launch, the Antigravity MCP step shape); the live proof settles each, with outcomes decided in advance in spec section 4.2.

## 7. Multi-machine posture
Machine-local by design: each machine writes its own work homes and launch folders, keeps its own rollback record (`.instar/state/engine-guard-hooks/<machine id>.json`) and its own signal state, and the rollback step acts only on that machine's record. The adapter file reaches every machine through the update path.

## 8. Rollback cost (spec section 5)
A plain revert runs no cleanup, so rollback is a roll-forward in two releases:
1. **Release N+1:** replace the adapter literal with an allow-everything stub; remove the Antigravity writer calls, the hooks drift check, the Gemini installer and launch check; keep setting `GEMINI_CLI_INSTAR_ADAPTER` (to the stub) and `GEMINI_CLI_INSTAR_NODE`; register `rollbackEngineGuardHooks` (already written and tested in this branch), which removes Instar's hook from every Antigravity work home the boot refresh lists and every slot folder under the agent's account folder, leaves the shared follow-me homes, and removes Instar's group from the Gemini project file of every folder in this machine's record and each worktree of its repository.
2. **Release N+2:** stop setting the launch variables. Keep the stub adapter file until every session launched before N+2 has ended or been respawned; delete it in a later release. <!-- tracked: CMT-2710 -->
No data migration; no agent state repair beyond those steps.

## Follow-on (2026-12-04, after the pre-push rule tests)
The push of the first commit was refused by two repository rule tests. This follow-on commit:
- **Exit backstop (behaviour change).** When the adapter is exiting without a verdict, it writes a deny. If that write itself fails, the catch used to swallow the error. It now sets exit code 2, so Gemini's hook command (`|| exit 2`) blocks the call. On Antigravity a missing answer stays the engine-decides residual under 2 (Under-block), to be recorded by the live proof. This narrows under-block and adds no over-block: it runs only when no verdict was written.
- **Catch tags (no behaviour change).** The adapter's other seven new catch blocks each carry an in-brace `@silent-fallback-ok` naming what they end in (a deny follows, the verdict is unaffected, or the call is refused), so the silent-fallback rule test stays at its baseline.
- **Spec.** The maturation plan's ladder line gives its reason in the `not applicable: <reason>` form the ladder rule test reads. The convergence stamp was rewritten by the spec-converge tool, and the author approval was re-applied.
Tests on the M5 for this tree: the four pre-push rule files 291/291 and the adapter unit test 37/37.

## Class-Closure Declaration (display-only mirror)
`defectClass: unbounded-self-action`, `closure: n/a`. Not applicable. No self-triggered action: the writes run at spawn, boot and drift repair, each idempotent, and the signal reader only reports.

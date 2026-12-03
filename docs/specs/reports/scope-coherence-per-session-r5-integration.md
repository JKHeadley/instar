# Round 5 — Integration reviewer — scope-coherence-per-session

Checkout: origin/main 8a913a6197 plus the rewritten spec (148 lines).

**Verdict: MINOR ISSUES** (two small design fixes, both cheap)

## Round-4 findings
- R4-1 (Codex had no collector): **resolved in direction.** Item 4 adds the collector to Codex PostToolUse. New findings 1 and 2 below follow from it.
- R4-2 (the start-up reset fails without auth): **resolved.** The problem statement is corrected, the bearer token and session id are sent, and the reset is gated on `startup`/`clear`. One loose end is in P1.
- R4-3 (no multi-machine posture): **resolved.** The machine-local defence is sound: `.instar/state/` is gitignored (`init.ts:1250`), and new ids are minted per spawn (`SessionManager.ts` ~11049). The inventory claim is wrong; see finding 3.
- R4-4 (standby guard): **partly resolved.** See finding 3.
- R4-5 (rules drift): **resolved** by `scopeCoherenceRules.ts` plus a parity test.
- R4-6 (rollback leftovers): **resolved.** The manual step is noted.
- R4-7 (no off switch): **not addressed.** Listed as P3.

## New findings
1. **DESIGN — the collector's stdout on Codex.** Today's collector always writes `{"decision":"approve"}` (PostUpdateMigrator.ts, getScopeCoherenceCollectorHook). The checkpoint's own header (~26271) records that Codex rejects approve-JSON on Stop as "invalid hook JSON output". The spec adds this script to Codex PostToolUse, running on every tool call, without saying what it writes. Fix: the collector writes empty stdout (Claude treats empty as approve), and a generated-hook test pins that for both engines.
2. **DESIGN — Codex input shape, and reads that only add.** Codex puts the command in `tool_input.cmd`, not `command` (PostUpdateMigrator.ts ~22117, ~23689), and the apply_patch name also appears as `functions.apply_patch` (~24617). The spec should name both fields and both name forms, and test `exec_command`, not only `apply_patch`. Separately, Codex has no Read or Skill tool. It reads specs with `exec_command` (`sed -n`, `rg`, `nl`), and those aren't on the read-only prefix list. So every read adds to the depth and nothing ever lowers it, and a reading-heavy Codex session gets a false nudge after about 20 shell calls. Fix: count `exec_command` reads of scope-document paths as a scope read (or at least not as an implementation action), or state the asymmetry and accept it.
3. **DESIGN (small) — wrong write-surface home.** `tests/fixtures/write-surface-inventory.json` lists *routes*, and its ratchet only lets it shrink ("may NEVER be added here"). A directory can't go there. Per-session writes belong in `WriteDomainRegistry` (domain `session-scoped`, the same as `saveSession`, line 289). The spec should also say whether `ScopeCoherenceTracker` still goes through StateManager's admission (`guardWrite` is private), or writes directly and bypasses the standby check it gets today through `state.set`.

## Precision
- P1: the generated session-start hook parses `source` only when the framework is claude-code (~21380). For Codex, EVENT comes from CLAUDE_HOOK_MATCHER or defaults to `startup`. The spec should say what Codex start-up and resume do. Also, the token falls back to a config.json grep, which returns a placeholder after `instar pair`; a hand-started session then gets a 401 again, without any sign.
- P2: `SafeFsExecutor` has no file rename (only `safeRenameDirSync`, which needs `worktreeTrashScope`). Use `fs.renameSync` (not linted) for the legacy rename, and SafeFs only for removals.
- P3: there is still no config knob to turn the checkpoint off.
- P4: in the mixed-version window, an old server that is still running recreates the flat file after migration. It is removed only on the next migrator run.

Standard B: not applicable. P20: a failed write allows the Stop, and a missing id isn't tracked; both are the least-harmful choice. Backup: the counts are throwaway.

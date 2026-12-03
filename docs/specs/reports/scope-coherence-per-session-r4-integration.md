# Round 4 — Integration reviewer — scope-coherence-per-session

Checkout: origin/main 8a913a6197 plus the spec.

**Verdict: SERIOUS ISSUES**

1. **DESIGN — Codex has no collector, so §3's Codex resolver work is aimed at a hook that doesn't exist.** `src/core/installCodexHooks.ts` puts `scope-coherence-checkpoint.js` on Stop (line 139), but PostToolUse only has `hook-event-reporter.js`. `scope-coherence-collector.js` is installed only for Claude (`init.ts` ~5635). Today a Codex checkpoint reads the shared file that Claude sessions fill. With per-session logs, a Codex log gets only `start`/`checkpoint-shown` events, so its checkpoint can never fire. That is a silent behaviour removal, and §10 says the opposite. Codex tool names (`exec_command`, `apply_patch`) also aren't counted by the collector. Fix: either say plainly that the Codex checkpoint goes inert (and drop the Codex PostToolUse resolver work), or add the collector to Codex PostToolUse and map the tool names, with a canary update.

2. **DESIGN — the problem statement is wrong about the session-start reset.** Both `getSessionStartHook()` (PostUpdateMigrator.ts:21959) and `src/templates/hooks/session-start.sh:53` send `POST /scope-coherence/reset` with **no Authorization header**. The sibling curls in the template do send one. `authMiddleware` (middleware.ts ~305–420) has no exemption for this path, so whenever an authToken is set the reset gets a 401 and does nothing. So today nothing resets: `sessionStart` is set once and never cleared, and the 5-minute minimum age is effectively dead. Fixes: correct the problem statement; say that the per-session `start` event brings back a minimum age that doesn't run today (a behaviour change, not "unchanged"); and add the bearer header to the legacy template's new reset in §6, or it will get a 401 too. The §5 claim that this "closes the mixed-version window" rests on a reset that already fails.

3. **DESIGN — Standard A: no `## Multi-machine posture` section.** The new surfaces (per-session logs, the creation lock, `scope-coherence-retention.json`, `scope-coherence-legacy-v1.json`) carry no posture declaration, so the default is unified-required. In practice they are machine-local: `init.ts:1250` gitignores `.instar/state/`, and a session lives on one machine. That needs a defended declaration (or a ratified exception), plus a statement that a session that moves machines starts from zero, which is a safe undercount.

4. **PRECISION — the standby guard isn't reachable as written.** `StateManager.guardWrite` is private (line 199) and works per write domain or kv key. A raw `appendFileSync` path needs a public seam and a write-domain entry. The hooks still bypass any guard, same as today.

5. **PRECISION — rules differ between the hook and the server.** The server's `QUERY_COMMAND_PREFIXES` includes `curl -s` and `python3 -c`, and the hook's list doesn't. "Exactly today's rules" should name which classifier decides `impl` events.

6. **PRECISION — rollback leaves files behind.** After a revert, up to 200 `scope-coherence--*.jsonl` logs and the counters file stay with nothing to clean them up. Note this, or give the old code's prune a path.

7. **PRECISION — no off switch.** No config knob is named for turning the checkpoint or the logs off.

Standard B: not applicable (no notice source). P20: the cap-reached result (allow) is explicitly the least-harmful one. Backup: the counts are throwaway, so leaving them out is acceptable.

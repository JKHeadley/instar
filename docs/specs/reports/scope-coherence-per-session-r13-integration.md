# Round 13 — Integration reviewer — scope-coherence-per-session

Checkout: origin/main 8a913a6197 plus the rewritten spec (177 lines).

**Verdict: CLEAN** (one precision note, no design findings)

## Round-12 finding
- R12-P1 (`safeRmdir` naming): **resolved.** The spec uses `safeRmdirSync` (SafeFsExecutor.ts:607), non-recursive, only on an emptied directory.

## New in this round, checked
- **A reset sets `lastActivity`.** This keeps a just-reset session from looking idle to the summary's newest-first order. The sweep still ages by mtime, which the reset's rewrite also refreshes. Consistent.
- **Leftover `local/` is swept by age only.** It is never removed by retirement, and repeated deletes from several machines are harmless. Consistent with ownership by directory.
- **Pool merge grouped by machine id, with `truncated` per machine.** Correct: the same session key can exist on two machines, and a flat merge would overwrite or double-count. Unreachable and old-version peers stay unknown.
- **The rejoin race is accepted.** Grounding: `registerMachine` refuses to re-register a revoked id as active ("sticky revocation", MachineIdentity.ts 553–565), and `mergeRegistry` keeps revocation sticky too. Only an explicit un-revoke brings an id back, so the window is narrower than the spec assumes. Accepting it is fine.

## Precision
- P1: item 7's response shape for `GET /scope-coherence` is still `{ version: 2, sessions: [...] }`. The Multi-machine posture section adds `scope: "machine"` and `resolver`, and the pool merge *accepts a peer only if* `scope: "machine"` is present. Put the full shape in item 7, or an implementer following item 7 alone ships a summary every peer rejects as "unknown".

Lens summary:
- Migration: always-overwritten hooks plus an idempotent rename.
- Backward compatibility: the only route callers are the session-start hooks, changed in the same release.
- Auto-update: reaches every agent.
- Posture: proxied-on-read, with a named pool read.
- Self-heal: there is no notice source.
- P20: every case that can't be measured removes or decides nothing.
- Backup: the counts are throwaway.
- Rollback: a revert plus a harmless leftover directory.
- Observability: the resolver field and the sweep counters.
- Off switch: none, as today, and recorded.

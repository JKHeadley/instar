# Security review, round 4: scope-coherence-per-session

**Verdict: MINOR ISSUES** (2 DESIGN, 4 PRECISION)

Grounded against origin/main source in this worktree: `src/server/middleware.ts`, `src/server/routes.ts` (11932-11977), `src/core/StateManager.ts`, `src/core/PostUpdateMigrator.ts` (session-start hook 21330+, collector 26082, checkpoint 26207), `src/templates/hooks/session-start.sh`.

## DESIGN

1. **The server must not wait synchronously for the creation lock (§4, §5).** §4 has a creator wait up to 2 s for `scope-coherence--create.lock`. §5 has the tracker use "the same append rule" from inside HTTP handlers. A synchronous wait there blocks the server's event loop. A hook killed by its host timeout leaves the lock in place for up to 30 s, and during that window every `record`/`reset` call for a new session id stalls the whole server for 2 s. A bearer holder can repeat this on purpose by sending fresh ids. Fix: the server path tries the lock once and, if it's held, skips the event (a safe undercount). Only the hooks wait.

2. **The bare session-start reset is not reaching the route today (Problem statement, §5, §6).** Both reset curls send no `Authorization` header: generated hook line 21959, and `session-start.sh:53`. Every other curl in those files does send one. `middleware.ts` requires the bearer whenever a token is configured, so on normal installs these calls get a 401. "Any new session clears every session's count" and the "closes the mixed-version window" rationale are therefore not grounded. The spec is factually wrong about current behaviour. Fix: correct the problem statement. Have §6's legacy curl send `Authorization: Bearer ${AUTH_TOKEN}`, or it stays dead. Keep the 400 for a bare reset as defence in depth, not as the fix for a live bug.

## PRECISION

3. **Stale-lock takeover race (§4).** Two creators can both judge the lock stale, and the second can rename aside the first one's fresh lock. Both then hold the lock, so "never passes 200" can fail and a counters update can be lost. Fix: write an owner nonce into the lock and re-check it after taking it, or soften the claim. Also name where the renamed-aside locks go and how they get cleaned up, since the sweep only matches `*.jsonl`.
4. **JSON built by shell interpolation (§6).** `{"sessionId": $INSTAR_SESSION_ID}` is unquoted. Build the body with `json.dumps`, so an id containing quotes can't inject `"all":true`.
5. **Input validation (§5).** `sessionId` in the query or body can be an array or object (`?sessionId[]=`). Require a non-empty string under a length cap, or return 400. Also state which wins when a request carries both `sessionId` and `all`.
6. **Standby guard (§5).** `StateManager.guardWrite` is private and now routes to WriteAdmission by key and scope. Name the public entry point, and whether the write is session-scoped. Today's wording assumes a callable guard that doesn't exist.

Checked and found clean: digest keys stop path traversal; prompt-injection reach narrows, because the reason now shows only basenames from the session's own log; the unscoped GET leaves out paths; routes stay bearer-gated under an operator-only prefix.

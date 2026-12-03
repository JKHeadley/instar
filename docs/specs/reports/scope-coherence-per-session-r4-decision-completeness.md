# R4 — Decision-completeness review: scope-coherence-per-session

Reviewed against origin/main 8a913a6197 in this worktree. Read-only; no tests run.

**Verdict: SERIOUS ISSUES**

Counts: `frontloaded-decisions: 2`, `cheap-tags: 1` (retention values called "starting values", §4 Basis), `contested-then-cleared: 1` (200 logs, 48 h, 2 s wait, 30 s stale lock), `contested-rejected: 1` (the 2,000 and 4,000 line caps), `open-user-decisions: 0`

## Findings

1. **DESIGN: the Codex resolver decision relies on a harness that doesn't exist (§3, Tests "Codex payload", Frontloaded Decision 2).** The spec says the "Codex hook contract canary harness captures SessionStart, PostToolUse and Stop payloads". `src/providers/adapters/openai-codex/canary/codexHookContractCanary.ts` does two things: (A) asserts the shape of `buildInstarCodexHookGroups`, and (B) probes the Codex binary's embedded event schema. It captures no live payloads. So partway through the run the builder has to get a real signed-in Codex session from somewhere, and the spec gives no fallback if it can't. Resolution: frontload a build default that doesn't need the capture (for example, `INSTAR_SESSION_ID` first on all three Codex events). Treat a captured payload as optional confirmation and name the exact procedure. Correct the claim about the harness.

2. **DESIGN: the reset premise may be wrong, and the new legacy reset won't authenticate (Problem statement, §5, §6).** Both session-start reset calls send no `Authorization` header: `PostUpdateMigrator.ts` around line 21959, and `src/templates/hooks/session-start.sh:53`, which sends the bearer on its health and reflection calls but not on the reset. `authMiddleware` answers 401 when the Bearer is missing, and I found no exemption for `scope-coherence`. If that holds, today's bare reset clears nothing. That undercuts the claim that "any new session clears every session's count", and the mixed-version argument for turning a bare reset into a 400. §6's new legacy reset (`{"sessionId": …}`) would also get a 401. Resolution: confirm this against a live agent, restate the problem, and decide whether the legacy call sends the bearer.

3. **DESIGN: the legacy template addresses a different log from the collector (§6 vs §3).** The legacy hook resets by `INSTAR_SESSION_ID`, but under the Claude order the collector keys on stdin `session_id` first. When the two ids differ, startup resets a log nobody writes to. §3's rule, "the same order on every event", is broken. The resolver test covers only the generated hooks. Resolution: have the legacy template read stdin, or declare it out of scope and say why.

4. **DESIGN (fixed-limit contest, rejected): the line caps (§4 Per log).** Boundary: after 2,000 lines no `impl` events are recorded; after 4,000 nothing is recorded and every Stop is allowed. Claimed basis: undercounting is safe, and these are "starting values". Independent check: once `impl` stops, depth can only fall, so the reminder is switched off for the rest of the session, not "delayed". Legitimate counterexample: a multi-hour autonomous build with more than 2,000 tool calls. That is the session the check exists for. Neither cap is an invariant. "Adjusted from the counters" names no arbiter and no cadence. Resolution: the cap must not silently end the check. One option is to roll over to a new log seeded with one replayed-state line (a new file, so no rewrite race). Otherwise keep the cap only as a disk floor, name who reviews `logCapReached` and when, and frontload that.

5. **DESIGN: the standby guard classification is left to the builder (§5).** `StateManager.guardWrite` is private and delegates to WriteAdmission. `set` is a shared, key-scoped write, blocked on a standby. The per-session logs are session-scoped, and a pool-active standby may write the sessions it owns (`assertSessionWriteAllowed`). The phrase "the same guard `set` uses" doesn't settle which class applies. Resolution: frontload `sessionScoped` with `scope: {sessionId}`, or shared key `scope-coherence`, and update `tests/fixtures/write-surface-inventory.json`.

6. **PRECISION: the side-effects inventory is incomplete.** It lists only the tracker, the routes and CapabilityIndex. It misses `tests/fixtures/write-surface-inventory.json`, and the tests that use the shared record (`ScopeCoherenceTracker.test.ts`, `scope-coherence-reentry.test.ts`, `CoherenceGateHook.test.ts`, `migration-parity-hooks.test.ts`, `builtin-manifest.test.ts`, the e2e test's bare reset).

7. **PRECISION: where the hourly-sweep timestamp is stored is unstated** (§4 Hourly, "once an hour per session").

8. **PRECISION: Frontloaded Decision 1's commitment to the Chief of Staff has an owner and a handoff, but no place in the run's completion condition.** The goal doesn't need it, so this doesn't block convergence.

Cleared: the 1 KB line and 512-character path limits (they keep each append small), and the pre-existing thresholds (unchanged, out of scope). The 200-log, 48-hour, 2-second and 30-second values fail toward missing a reminder, never a false one, and touch no item in the non-cheap list. Add a one-line basis for each.

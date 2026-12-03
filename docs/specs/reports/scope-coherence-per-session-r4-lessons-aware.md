# Lessons-aware review, round 4: scope-coherence-per-session

Reviewer: lessons-aware (independent subagent, read-only). Spec: `docs/specs/scope-coherence-per-session.md`. Source read at worktree HEAD `8a913a6197` (origin/main plus the spec).

Sources loaded: the spec; `docs/INSTAR-DESIGN-PRINCIPLES-AND-LESSONS.md` (P1-P26, L1-L17, B1-B39); `CLAUDE.md` Standards; the prior convergence report; the agent memory index. The spec has no `lessons-engaged:` frontmatter, so there was nothing to verify under step 5. Foundation files read for Q4: `src/core/PostUpdateMigrator.ts` (the collector, checkpoint and session-start generators), `src/core/ScopeCoherenceTracker.ts`, `src/server/routes.ts` (scope-coherence routes), `src/server/middleware.ts` (the auth gate), `src/core/StateManager.ts` (`get`/`set`/`guardWrite`), `src/core/installCodexHooks.ts`, `src/commands/init.ts` (Claude hook registration), `scripts/lint-no-direct-destructive.js`, `tests/unit/write-domain-conformance-ratchet.test.ts`.

---

### F1: Codex has no scope-coherence collector, so the Codex resolver design has nothing to act on

- **Severity:** high
- **Class:** DESIGN (the spec is factually wrong about the system)
- **Index reference:** Q4 "a claim whose carrier does not exist"; P20 (Verify the State, Not Its Symbol); P25
- **Source doc cited by the index:** `docs/specs/blindspot-class-symbol-vs-state.md`; P25 entry
- **Spec section that triggers the finding:** §3 "Codex: decided once at build time from a real Codex session ... startup resets the log the collector then writes to", §10 "The scope hooks are installed for Claude Code (...) and Codex (`installCodexHooks.ts`)", and the Tests bullet "resolver: ... session-start, collector and checkpoint hooks all address the same log, for both the Claude and the Codex order".
- **What contradicts/ignores the lesson:** In `src/core/installCodexHooks.ts` the Codex `PostToolUse` group is only `hook-event-reporter.js` (lines 147-149). Only `scope-coherence-checkpoint.js` is installed, on Stop (line 139). The collector is registered only for Claude, in `src/commands/init.ts` (lines 5633-5664, matchers Edit/Write/Bash/Read/Skill). Even if it were installed, the collector counts only the tool names `Edit`, `Write`, `Bash`, `Read` and `Skill`. Codex reports `exec_command` and `apply_patch` (as the comment at installCodexHooks.ts lines 102-104 notes). What this means today: a Codex session's checkpoint reads the shared file that Claude sessions on the same machine fill. That is the defect in its purest form. After this change, a Codex session's log only ever gets `start` and `checkpoint-shown` events, so its depth stays 0 and the checkpoint never fires on Codex. That may be the right result, but the spec doesn't say so. It also spends a build-time payload capture, a canary-harness step and a resolver branch on an engine whose counter is never fed. The "Codex order" resolver test would pass without testing anything real.
- **Required resolution:** In §3, §10 and Tests, say plainly that Codex has a checkpoint but no collector. Then pick one of two options. (a) State that after this change the checkpoint is inert on Codex, which removes today's cross-engine false reminders, drop the Codex payload-capture step and the Codex resolver branch, and list "no scope counter on Codex" under Left behind with Framework-Agnostic. (b) Add the collector to Codex `PostToolUse` with Codex tool-name mapping (`exec_command` to Bash, `apply_patch` to Edit), update the Codex contract canary's expected slots and the `installCodexHooks` migration, and keep the resolver work. Either way, the Benefit statement must say what Codex sessions get.
- **If deferral acceptable, gate:** Option (a) is a disclosure, not a deferral. Option (b) deferred would need a Left behind entry with an owner.

### F2: The session-start reset never authenticates today, so "any new session clears every session's count" is false, and the 400 / `all` wall guards a path that already does nothing

- **Severity:** high
- **Class:** DESIGN (the problem statement and §5/§6 are wrong about the system)
- **Index reference:** L7 (Bug-fix evidence bar); P20; P25 (redundant wall); P26
- **Source doc cited by the index:** `.instar/memory/feedback_bug_fix_evidence_bar.md`; P25 and P26 entries
- **Spec section that triggers the finding:** Problem statement: "The session-start hook calls `POST /scope-coherence/reset` with no session, so any new session clears every session's count." ELI16: "a session starting anywhere wipes the count for everyone." §5: "This closes the mixed-version window: an old session-start hook that still sends a bare reset can no longer clear other sessions' counts." §6: the legacy template "sends `POST /scope-coherence/reset` with `{"sessionId": $INSTAR_SESSION_ID}`."
- **What contradicts/ignores the lesson:** The installed session-start hook sends `curl -s -X POST "http://localhost:${PORT}/scope-coherence/reset"` with no `Authorization` header (`PostUpdateMigrator.ts` line 21959). The legacy template does the same: `src/templates/hooks/session-start.sh` line 53 sends its other calls with a bearer token, but not this one. `authMiddleware` (`src/server/middleware.ts` lines 300-380) exempts only `/health`, `/ping` and a few exact paths, so with any auth token configured the reset returns 401 and resets nothing. The hooks write `.instar/state/scope-coherence.json` directly, never through the server (`STATE_FILE`, lines 26103 and 26231). In production, then, the shared count is never cleared at session start. It only grows and falls with doc reads across every session on the machine. That is a different and arguably worse defect than the one described, and it changes the evidence for the design:
  - The 400-on-bare-reset plus `{ all: true }` wall protects against an old hook that already can't reach the route. That makes it a P25 wall with no protection behind it.
  - The §6 legacy-template fallback, which adds `sessionId` to the same curl, will also return 401 unless it gains the header.
  - Nobody reproduced the original failure (L7). Reproducing it would have shown this.
  - The ELI16 tells a context-free reader something that doesn't happen (P26).
- **Required resolution:** Correct the Problem statement and the ELI16: session start does not reset today, because the call is unauthenticated, so counts carry over across sessions indefinitely. Add a reproduction step to Tests or the PR evidence: two sessions on a live agent, showing the cross-session bleed and the 401 on reset. In §5, either drop the "mixed-version window" reasoning, keeping 400-without-session only as API hygiene and saying so, or justify it from a caller that really does authenticate. In §6, either make the legacy template send the bearer header (`AUTH_TOKEN` is already in scope there) or drop the legacy-template change as inert. The new generated hook appends `start` directly to the file, so it needs no auth. State that.
- **If deferral acceptable, gate:** not deferrable. These are factual corrections.

### F3: The hook and the server already apply different counting rules; "replay with exactly today's rules" and fixtures from the tracker would silently change live behaviour, and the design adds a third hand-mirrored copy

- **Severity:** high
- **Class:** DESIGN
- **Index reference:** Q4 foundation audit; P20 mode C (one map diverging from a plural territory); P1 (Structure > Willpower)
- **Source doc cited by the index:** `docs/specs/blindspot-class-symbol-vs-state.md`; `CLAUDE.md` Standards
- **Spec section that triggers the finding:** §1 "computed by replaying its log with exactly today's rules"; §3 "One resolver function, generated into all three hooks ... and mirrored in the server"; §8 "Unchanged behaviour inside a session"; Tests: "checked against fixtures recorded from the current single-record tracker".
- **What contradicts/ignores the lesson:** The live counter is the generated collector, not `ScopeCoherenceTracker`, and the two have already drifted. The collector's `QUERY_PREFIXES` (`PostUpdateMigrator.ts` lines 26110-26113) leave out `'curl -s'` and `'python3 -c'`, which the tracker treats as queries (`ScopeCoherenceTracker.ts` lines 96-100). The collector also records `agentActivity`, which the tracker doesn't. So "today's rules" names two different rule sets. Fixtures recorded from the tracker would stop counting `curl -s ...` and `python3 -c ...` Bash calls in live sessions, against §8's promise. The design then copies the resolver, the append rule and the retention logic (caps, creation lock, eviction, counters) once more, into a generated JS string and into server TypeScript. Nothing structural keeps those copies in step, and the existing drift shows they won't stay in step by intention alone.
- **Required resolution:** In §1 and §8, name which rule set is canonical. The collector is what runs, so it's the natural choice, unless the spec deliberately aligns the two and says so. Build the fixtures from that set. Then add structure against drift: either generate the hook's rule, resolver and retention code from one shared source module that the tracker also imports, or add a parity test that runs the generated hook and the tracker over the same event sequences and fails on any difference, including the query-prefix list and the key derivation. Say what happens to `agentActivity`: dropped, because it has no reader (grep finds none outside the hook), or carried as an event kind.
- **If deferral acceptable, gate:** not acceptable. The drift already exists.

### F4: The 2,000/4,000-line caps switch off the reminder for exactly the sessions it exists for

- **Severity:** high
- **Class:** DESIGN (fixed-limit contest, MATERIAL)
- **Index reference:** Fixed-limit contest (Judgment Within Floors); P24 (Never Silently Cut the Data a Decision Depends On); P25
- **Source doc cited by the index:** P24 entry, `docs/audits/truncated-judgment-input.md`; reviewer template fixed-limit section
- **Spec section that triggers the finding:** §4 "After 2,000 lines, `impl` events are no longer appended ... After 4,000 lines, nothing more is appended, and the checkpoint allows every Stop for that session"; "Basis: losing or capping a log is always safe ... starting values, not measured bounds."
- **What contradicts/ignores the lesson:** The checkpoint exists for long, deep implementation runs. A Claude `session_id` survives resume and compaction, and this agent runs standing sessions for days, which easily passes 2,000 tool events. After line 2,000, a single scope read lowers the depth, and with `impl` no longer recorded it can never climb back to 20. The reminder is gone for the rest of the session, with no in-band disclosure to the session. Past 4,000 lines it is off by design. "Always safe because it only undercounts" holds for false reminders. But the cost lands entirely on the target population, so the benefit left for a long session is zero. The stated basis ("starting values") is circular under the template's rule. A legitimate counterexample is rejected: a 3-day autonomous build session, which is the archetypal case Dawn's 232nd Lesson describes.

  | Limit | Boundary | Claimed basis | Independent evidence | Legit counterexample rejected | Verdict |
  |---|---|---|---|---|---|
  | impl drop | 2,000 lines/log | "starting value", undercount safe | none measured; 4 MB/replay cost is the real concern | multi-day standing session loses reminder after first doc read | REJECT (DESIGN) |
  | log stop | 4,000 lines/log | same | same | same, reminder fully off | REJECT (DESIGN) |
  | log count | 200 logs | disk bound, oldest evicted | plausible floor; eviction is safe (fresh count) | none found for live sessions (eviction by mtime spares active logs) | accept as floor; record basis `irreversible-consequence: unbounded disk growth` |
  | stale prune | 48 h untouched | disk bound | safe direction | none found | accept |
  | lock wait / stale | 2 s / 30 s | starting values | untested (spec says so) | a slow disk skips a `start`, leaving stale depth | accept with measurement as listed, PRECISION |
  | path cut | 512 chars, <1 KB line | O_APPEND atomicity | PIPE_BUF-style small-write argument | none found | accept (`external-constraint`) |

- **Required resolution:** Replace the per-log line caps with a bound that keeps the counter working. One option: at a size threshold, the next *creator-lock holder* starts a new generation file (`...--<key>.<n>.jsonl`). Its first line is a `snapshot` event holding the replayed state, and the old generation stays read-only until pruned. That is still append-only within a file, with no rewrite of a live file. Alternatively, keep a small cap but say in-band (in the checkpoint's allow path, or in the next `start`) that the session's counter is saturated, and give the measured distribution of tool events per session that justifies the number. Whatever replaces them, the basis must not be "starting values".
- **If deferral acceptable, gate:** a P10 `principal-deferral-approval` would be needed, since this re-creates a silent "reminder doesn't fire" outcome for long sessions.

### F5: The "same standby write guard StateManager uses for set" has no public carrier, and "exactly as today" refuses writes the standby layer now admits for owned sessions

- **Severity:** medium
- **Class:** DESIGN
- **Index reference:** Q4 claim-without-carrier; P21 (Always a Multi-Machine Entity)
- **Source doc cited by the index:** `docs/specs/standby-write-reconciliation.md` (via StateManager comments); P21 entry
- **Spec section that triggers the finding:** §5 "first calls the same standby write guard `StateManager` uses for `set`, so a read-only standby refuses writes exactly as today."
- **What contradicts/ignores the lesson:** `StateManager.guardWrite` is `private` (`StateManager.ts` line 198). It resolves a write *domain* through the attached `WriteAdmission` and admits `sessionScoped` writes on a pooled standby that owns the session (lines 136-147 and 196-233). A per-session log is session-scoped state. Copying `set`'s behaviour, which is shared-cluster and always blocked on standby, would refuse the server path for sessions that a pooled standby legitimately runs. The hooks, meanwhile, write the same files with no guard at all. The design also adds a new write surface outside `StateManager` that the write-domain registry and the conformance ratchet (`tests/unit/write-domain-conformance-ratchet.test.ts`) don't know about. The routes are already in the TODO baseline of `tests/fixtures/write-surface-inventory.json`. Finally, the spec gives no cross-machine posture for the logs.
- **Required resolution:** Name the real carrier. Either add a public `StateManager.assertSessionScopedWrite(sessionKey)`, next to the existing `assertSessionWriteAllowed`, that runs `guardWrite(..., { sessionScoped: true, scope })`, or route the append through a new StateManager method. State the intended standby verdict: allowed for an owned session when the pool is active. Register the write domain, or keep the routes in the baseline with a reason. Add a posture line: the logs are machine-local because they are the scratch state of one running process, and a moved conversation starts a fresh count. That is the honest P21 justification, and it needs writing down.
- **If deferral acceptable, gate:** n/a.

### F6: Log and lock removal in the generated hooks escapes the destructive-fs containment funnel

- **Severity:** medium
- **Class:** DESIGN
- **Index reference:** L12 (Comprehensive Destructive-Tool Containment); P19
- **Source doc cited by the index:** `docs/specs/COMPREHENSIVE-DESTRUCTIVE-TOOL-CONTAINMENT-SPEC.md`
- **Spec section that triggers the finding:** §4 "the creator removes the oldest logs ...", "Hourly: ... removes logs untouched for 48 hours", "A lock older than 30 seconds ... is taken over by renaming it aside."
- **What contradicts/ignores the lesson:** The spec never names `SafeFsExecutor`. In the server tracker, which also creates logs and so also evicts (§5), `scripts/lint-no-direct-destructive.js` will force the funnel. The generated collector, checkpoint and session-start code, though, are template literals inside `PostUpdateMigrator.ts`, and the AST lint can't see an `unlinkSync` inside a string. So the hooks would do unaudited deletes in `.instar/state/`, guarded only by a prefix and suffix match. The renamed-aside stale lock directories are never removed, so they pile up without bound.
- **Required resolution:** Engage L12 explicitly. Say the server path uses `SafeFsExecutor`. For the generated hooks, give the exact match rule (a regex anchored to `^scope-coherence--s-[0-9a-f]{32}\.jsonl$`, never a glob), refuse anything that resolves outside `state/` (realpath check), and add a unit test that the generated text contains no other delete target. Say how renamed-aside lock directories are removed: the same lock holder deletes them, matched by the exact `scope-coherence--create.lock.stale-*` name.
- **If deferral acceptable, gate:** n/a.

### F7: The `start` event's lifecycle sources are unstated, and session-start fires on resume, clear and compact

- **Severity:** medium
- **Class:** PRECISION
- **Index reference:** P20 (verify the state), B8 (scope hook = grounding)
- **Source doc cited by the index:** `feedback_scope_hook_is_grounding_not_termination.md`
- **Spec section that triggers the finding:** §6 "It appends a `start` event (which resets the count, as a reset does)".
- **What contradicts/ignores the lesson:** The generated session-start hook runs for `startup`, `resume`, `clear` and `compact` (its header, and the `HOOK_SOURCE` handling). If `start` is appended for every source, each compaction or resume of a long session zeroes the depth and restarts the 5-minute minimum age. That masks the counter in exactly the long sessions F4 is about. Because today's reset does nothing (F2), this would be a real behaviour change, not "unchanged".
- **Required resolution:** Say which sources append `start`. Startup only is suggested: `clear` already gets a new id, and resume and compact keep the session's work. Add a test for it.
- **If deferral acceptable, gate:** n/a.

### F8: The "at most once an hour per session" sweep has no state to carry it

- **Severity:** low
- **Class:** PRECISION
- **Index reference:** Q4 claim-without-carrier; P19
- **Source doc cited by the index:** P19 entry
- **Spec section that triggers the finding:** §4 "Hourly: ... at most once an hour per session."
- **What contradicts/ignores the lesson:** None of the event kinds (`impl`, `scope-read`, `grounding`, `checkpoint-shown`, `reset`, `start`) records a sweep. The counters file's `updatedAt` is global and changes on every retention event. As written, nothing tells a collector whether it swept within the hour, so either it sweeps on every call (taking the lock on the hot path) or it doesn't sweep.
- **Required resolution:** Name the carrier: for example, a global `lastSweepAt` in `scope-coherence-retention.json`, checked before taking the lock, which makes it "once an hour per machine". Or add a `sweep` event kind.
- **If deferral acceptable, gate:** n/a.

---

## Experience fit

- **Attributable goal and source:** the Chief of Staff's assignment (message 2924bf38, which I couldn't open from here) and outside PR #133's diagnosis: one session's reminder should come from that session's own work. No owner ask is involved.
- **Ordinary journey:** a session edits heavily and gets one Stop reminder. A quiet neighbouring session gets none. Contrasting cases: a Codex session (F1: never reminded after the change, falsely reminded before it); a multi-day standing session (F4: reminder lost after line 2,000); a compaction mid-build (F7: depth may reset).
- **Evidence and limits:** no measurement of reminder frequency or false-reminder rate exists in the spec. The cross-session bleed is inferred from code, and the claimed reset path doesn't work (F2). Unknown is not zero.
- **Trust or approval portion:** not applicable. The change adds no owner approval or trust surface. The checkpoint's one-turn Stop delay is pre-existing and is honestly recorded as left behind.

## Benefit survives the walls (P25) and self-contained documents (P26)

- **Walls added:** line caps (cost: long-session reminders, see F4); 200-log eviction (low cost; protection unique); 48 h prune (low cost); 2 s lock wait (a skipped event in rare cases); 400 on bare reset (protects nothing today, F2); summary-only unscoped GET (protects paths; low cost; kept).
- **Benefit left:** for short and medium Claude sessions, correct per-session reminders. That is the real gain. For Codex sessions, none (F1). For sessions past 2,000 events, none (F4). No number is given, and none can be until reminder rates are measured.
- **ELI16:** clear and plain, but it states a false current behaviour ("a session starting anywhere wipes the count", F2), and it claims "existing agents are migrated" without saying Codex gets no counter. A decider would be misled on the first point, so this is DESIGN. It is folded into F2.

## Checked and not raised

P3 (the hooks are always-overwritten built-ins; the legacy file is renamed by an idempotent step), P4 (unit, integration and e2e are all planned), P2 (the decision point's power is unchanged and honestly recorded), P10 (left-behind items are pre-existing, not recurrence-risking), L13, L14, L15, L11 (not touched), P17, P22, P23 (no notifications).

SUMMARY: 0 critical, 4 high, 3 medium, 1 low findings. Convergence-blocking: Y.

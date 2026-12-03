# Build notes — scope-coherence counter per session

Spec: `docs/specs/scope-coherence-per-session.md` (converged and approved 29 Nov 2026). Worktree branch: `fix/scope-coherence-per-session`, off origin/main 8a913a6197. Nothing is committed.

No test suite, vitest, tsc or build has been run. Checks done:
- The two generated hooks were rendered from their TypeScript source and pass `node --check`. One smoke run of the rendered hooks confirmed:
  - 22 edits for one session lead to a block on Stop;
  - a second Stop within the cooldown is allowed;
  - a plan read in a session with no file writes nothing;
  - files are written under `state/scope-coherence/local/<key>.json` and `.checkpoint.json`.
- Both Python reset snippets compile.
- The generated reset block passes `bash -n` and runs inside its surrounding `if` blocks.
- The legacy template passes `bash -n`.

## Files changed

**New**
- `src/core/scopeCoherenceRules.ts`: one rule list and its limits; the key rule, id contract and machine-directory resolver; the pure step `applyToolEvent` and the 4 KB trim. Spec items 1, 2 and 5, plus the posture's resolver.
- `src/core/ScopeCoherenceStore.ts`: server side.
  - Atomic writes using an exclusive temporary file. A reset only rewrites files that already exist, with an authoritative `resetAt`. Item 1.
  - Per-session detail and the machine summary. Item 7.
  - The hourly sweep. It runs once at start, then hourly; it is unref'd and never overlaps itself. It works by session, collector file first, and handles the 48-hour idle rule, the 1,000-session cap, temporary files and orphan checkpoints. Deletes go through `SafeFsExecutor.safeUnlinkSync` in batches of 50 with a yield between batches, and listing and stats use `fs.promises`. Item 6.
  - Retired-peer removal: requires a clean registry, this machine's own active entry, a present but inactive peer entry, and every file idle 7 days. Files are removed one by one, then the directory with `safeRmdirSync` only once empty, with skip reasons recorded. Multi-machine posture.
- `src/data/awareness/scope-checkpoint-per-session.md`: the Agent Awareness entry.
- Tests:
  - `tests/unit/scope-coherence-per-session.test.ts`
  - `tests/unit/scope-coherence-hooks-per-session.test.ts`
  - `tests/e2e/scope-coherence-per-session-lifecycle.test.ts`
  - `tests/fixtures/scopeCoherenceBoundaryIds.ts`: shared non-ASCII boundary ids.
  - `tests/integration/scope-coherence-pool.test.ts`: `?scope=pool` over real HTTP between `createRoutes()` instances.
  - `tests/integration/scope-coherence-old-reset-repro.test.ts`: the reproduction against an authenticated server.
  - `tests/fixtures/scope-coherence-main-8a913a6197-session-start-reset.sh`: the reset block exactly as origin/main 8a913a6197 rendered it. It holds lines 21337 and 21950–21959 of the hook source, with `\$` unescaped and the surrounding `if` blocks closed, and its header gives the command that regenerates it.

**Modified**
- `src/core/ScopeCoherenceTracker.ts`: rewritten per session. It takes a session id, uses the store and the rules, and `shouldTriggerCheckpoint` is read-only. Items 5 and 7.
- `src/server/routes.ts`: the four routes take `sessionId` under the id contract, with 400 for a missing, array or object id, or one over 1,024 bytes.
  - `GET` returns the summary, or detail with `?sessionId=`, and supports `?scope=pool` through `readReaperPoolPeers`. Results are grouped by the contacted peer. Answers with an invalid or old shape are reported as unknown "older-version-or-invalid", and a peer whose resolver isn't ok or local as unknown with that reason.
  - `/check` is read-only.
  - A bare reset, or one whose body has `all`, gets 400.
  - 503 when the identity can't be resolved.
  - One store per server starts the sweep, and `ctx.scopeCoherenceStop` is bound for shutdown.
  - Item 7 and the posture's remote read.
- `src/core/PostUpdateMigrator.ts`:
  - The collector and checkpoint hooks are regenerated per session, with the rule JSON embedded as `const SCOPE_RULES = …;`. The collector writes only when a value changes, has a late-write guard on `resetAt` and never deletes. The checkpoint ignores a cooldown older than `resetAt`, records before it blocks, allows on a failed write, shortens names to 100 characters, and uses the new wording "since your first edit". Items 1, 3, 9 and 11.
  - The generated session-start reset is authenticated. It reads `source` itself, resets only on `startup` or `clear`, and builds its body with `json.dumps`, with the hook's `session_id` first. Item 8.
  - `migrateScopeCoherencePerSession()`, called from `migrate()` right after `migrateHooks`. Item 10.
- `src/templates/hooks/session-start.sh`: the legacy reset reads stdin with a bounded read (the script is passed through `-c` so stdin stays free), uses the same rules, and sends no header when there's no token. Item 8.
- `src/server/AgentServer.ts`: `stop()` calls `routeContext.scopeCoherenceStop()`, the same late-bound pattern as `jobCoverageStop`, so the hourly sweep timer stops with the server.
- Codex files: none changed (fourth pass reverted them to origin/main 8a913a6197). The checkpoint stays on Codex Stop, inert. Item 4 as amended.
- Existing tests updated:
  - `tests/unit/ScopeCoherenceTracker.test.ts` (rewritten);
  - `tests/integration/scope-coherence-routes.test.ts` (rewritten, including a sweep with no request involved);
  - `tests/e2e/scope-coherence-lifecycle.test.ts` (rewritten per session).

## Decided during the build (not settled by the spec or the code)

1. **Record route at the session cap returns 429** with `scope-session-cap`. The spec says "refuses" without naming a code.
2. **Two test-only switches, both inert outside the test runner.** `INSTAR_SCOPE_TEST_PAUSE_MS` in the hooks pauses between the first read and the final re-read (the pause, late-write and barrier tests need it) and runs only when `VITEST` is set. `INSTAR_SCOPE_SWEEP_UNDER_TEST=1` lets a test opt in to the sweep timer, which is otherwise skipped under `VITEST`. The `INSTAR_SCOPE_SWEEP=off` switch has been deleted, since no test needed it.
3. **The sweep starts in `createRoutes`** and stops in `AgentServer.stop()` through `ctx.scopeCoherenceStop`. A test that mounts `createRoutes` directly calls `ctx.scopeCoherenceStop()` itself, as the pool test does. The timer is unref'd regardless.
4. **Codex slot shift.** Superseded in the fourth pass: the checkpoint is no longer unregistered on Codex, so the Codex Stop slot layout is unchanged and nothing needs re-trusting.
5. **Generated-hook rule JSON** embeds the limits as well as the rules, so the checkpoint's thresholds come from the same module.
6. **`ScopeCoherenceState` type** now means the per-session detail shape, `ScopeSessionDetail`. The routes' import of it was removed.

## Gaps closed in the second pass

- **`?scope=pool`** (`tests/integration/scope-coherence-pool.test.ts`):
  - an unreachable peer shows as unknown;
  - an old-version answer (the pre-change shared record) and an invalid answer show as unknown, `older-version-or-invalid`;
  - two peers returning the same session key stay separate under their machine ids (3 and 5);
  - a pool read right after a reset on a peer validates and shows that session at 0 beside an untouched one;
  - a reachable peer with an unreadable identity shows as unknown with reason `identity-unreadable`, beside a healthy empty peer;
  - a machine id inside a peer's body is ignored in favour of the contacted peer.
- **Reproduction** (`tests/integration/scope-coherence-old-reset-repro.test.ts`): the fixture block runs against a real AgentServer with an auth token and a seeded count of 6. A recording front layer captures the status the server answered. The test expects 401, no Authorization header, and the count still at 6.
  - The 401 comes from the auth middleware, which comes before the routes and is the same as on main. So the result holds for main's server too, even though the routes behind the middleware are the new ones.
  - If the run shows otherwise, the test fails, and the spec's problem statement is corrected to match.
- **Sweep timer** stopped in `AgentServer.stop()`.
- **`INSTAR_SCOPE_SWEEP`** deleted.

## Third pass — reviewer concerns on ce4000337

1. **Codex Stop slot shift (must-fix).** Fixed in this pass with an armed-layout record, then withdrawn in the fourth pass after a second review (see below).
2. The generated session-start reset now gets `SC_TOKEN="${TOKEN:-$INSTAR_AUTH_TOKEN}"` (the hook's own token, which falls back to config) and, as a last resort, reads `authToken` from `$CB_CONFIG_FILE` (the agent-home config).
3. Both generated scope hooks resolve `INSTAR_AGENT_HOME/.instar` first when that directory exists, else `CLAUDE_PROJECT_DIR/.instar`, for the state path and `machine/identity.json`. Tests: worktree session writes under the agent home; a home without `.instar` falls back. Hook tests now clear `INSTAR_AGENT_HOME` so the runner's own environment cannot leak in.
4. `tests/integration/scope-coherence-old-reset-repro.test.ts` now also runs the whole generated session-start hook with async spawn against the authenticated server: env token (200, own session only, bystander kept), config-file token only (200), and resume (no reset).
5. The repro asserts only the 401; the seeded-count claim is gone.
6. `migrateScopeCoherencePerSession` now sits above `migrateHooks`'s doc comment.
7. Fake-timer test: the sweep runs at start, every hour with no request, and stops on `stop()`.
8. `sweepDir` counts an eviction only when the collector unlink really removed a file (`unlinkOutcome`), not when it was already absent. Test added.
9. `GET /scope-coherence?sessionId=` returns 503 with `resolver` while the identity is unreadable, like record and reset. Route test added.
10. Python id checks (generated and legacy) use `encode('utf-8', 'surrogatepass')`. `loneSurrogate` added to the shared boundary ids, tested in the JS hooks and the generated reset.

Checks run (no tests): Python syntax of both reset snippets, `bash -n` on the legacy template, `node --check` on both rendered scope hooks.

## Fourth pass — Codex machinery cut, worktree reset, smaller fixes

The second review found two holes in the armed-layout fix: the post-arm readback passes on stale hashes when the trust driver silently does nothing, and the record is stored per project while trust is per Codex home. The coordinator cut the machinery instead.

- **(A) Codex reverted.** `installCodexHooks.ts`, `codexHookTrust.ts`, `codexHookArm.ts`, the canary and its test, `installCodexHooks.test.ts`, `codexHookTrust.test.ts` and `codexHookArm.test.ts` are back to origin/main 8a913a6197. The checkpoint stays on Codex Stop, so the slot layout is unchanged. On Codex it reads only its own session's file, which no collector writes, so it never fires. The hooks test now asserts the checkpoint is still registered on Codex Stop, and that a Codex Stop for a session with no file stays silent and writes nothing.
- **(B) Spec.** Item 4 and Frontloaded Decision 2 now say Codex stays registered but inert, why (unregistering shifts the trusted Stop slots and the arming check can't see it, code review 29 Nov), and the accepted residual (a Codex session resolving a Claude session's id would see its count; ids are per-process UUIDs). The test list, the decision-point line, the fleet line, Left behind and the eli16 file match.
- **(C) Worktree reset.** The generated session-start reset is its own block, outside `if [ -f "$INSTAR_DIR/config.json" ]` and the health check. It reads the port from `$CB_CONFIG_FILE` (agent home first) and runs whenever a port is found. New test: the whole hook with `CLAUDE_PROJECT_DIR` set to a worktree with no config.json resets with 200, port and token from the agent home.
- **(D) Awareness entry.** It says the `sessionId` is the Claude Code hook `session_id`, not `INSTAR_SESSION_ID`, and that Codex sessions have no count to read.
- **(E) Leftover local/ on a paired machine.** The 48-hour age sweep only: no session cap and no one-hour orphan cleanup (`sweepDir(..., { orphans: false })`).
- **(F) Legacy move.** The time is set on the shared file before the rename (a rename keeps it), and a move record `state/scope-coherence.legacy-v1.moved.json` is written with it. A legacy copy found with no move record gets its clock restarted (time reset, record written) instead of being deleted. After 7 days the copy and the record are removed together. Tests updated.
- **(G) Sweep start.** `ScopeCoherenceStore.start()` does nothing with no state dir, or under `VITEST` unless `INSTAR_SCOPE_SWEEP_UNDER_TEST=1`. The routes integration test (start-up sweep) and the fake-timer test opt in; a new test shows it stays off otherwise.
- **(H)** The `INSTAR_SCOPE_TEST_PAUSE_MS` pause runs only when `VITEST` is set.

Checks run (no tests): `node --check` on both rendered scope hooks, `bash -n` on the rendered generated session-start hook, Python syntax of the reset snippet.

## Still open

- The rejoin-race acceptance case is covered only by the stale-registry test, which shows a fresh peer write survives two sweeps.
- The awareness entry must be staged in a gated commit for the decision audit (README of `src/data/awareness`).
- `src/data/builtin-manifest.json` is generated at build, and the hook content hashes change there.

## Test files to run (Monday, Studio Turns slot)

```
tests/unit/scope-coherence-per-session.test.ts
tests/unit/scope-coherence-hooks-per-session.test.ts
tests/unit/ScopeCoherenceTracker.test.ts
tests/unit/scope-coherence-reentry.test.ts
tests/unit/CoherenceGateHook.test.ts
tests/unit/migration-parity-hooks.test.ts
tests/unit/builtin-manifest.test.ts
tests/unit/http-to-command-hook-migration.test.ts
tests/unit/awareness-entry-registry.test.ts
tests/integration/scope-coherence-routes.test.ts
tests/integration/scope-coherence-pool.test.ts
tests/integration/scope-coherence-old-reset-repro.test.ts
tests/e2e/scope-coherence-lifecycle.test.ts
tests/e2e/scope-coherence-per-session-lifecycle.test.ts
```

Plus `tsc` (with special attention to `routes.ts`, where `reaperPoolLimiter` is referenced inside a handler declared before it), and any test that greps the generated session-start hook text: `git grep -l "getHookContent('session-start')" tests`.

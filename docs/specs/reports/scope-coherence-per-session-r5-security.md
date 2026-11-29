# Security review, round 5: scope-coherence-per-session

**Verdict: MINOR ISSUES.** 0 DESIGN, 4 PRECISION findings. Nothing in this round sends the spec back.

Grounded against this worktree (origin/main): `src/server/middleware.ts`, `src/server/routes.ts` 11932-11977, `src/core/SafeFsExecutor.ts`, `src/core/StateManager.ts` (`guardWrite`, `set`), `src/providers/adapters/openai-codex/transport/codexSpawn.ts:242`, `src/commands/init.ts:982`, the generated hooks in `PostUpdateMigrator.ts`, and `src/templates/hooks/session-start.sh`.

## Round-4 findings

1. Server waiting synchronously on the lock (DESIGN): **resolved.** There are no locks any more, and the unscoped GET reads files asynchronously.
2. Bare reset getting a 401 (DESIGN): **resolved.** The Problem statement now matches the source (both resets carry no header, and the middleware has no exemption). §8 sends the bearer.
3. Stale-lock takeover race: **moot.** Locks are gone. §3 accepts the remaining same-session race explicitly, and its cost is a nudge that comes about one action early or late.
4. JSON built by shell interpolation: **resolved** (§8 uses `json.dumps`).
5. `sessionId` validation: **resolved** (§7: a string of at most 256 characters; arrays and objects get 400; `sessionId` together with `all` gets 400).
6. Standby guard: **mostly resolved.** See finding 4 below.

## New findings (all PRECISION)

1. **The 2 KB bound isn't enforced (§1, §7).** The tracker stores the whole `toolInput.file_path`, so a long path, or a bearer `POST /record`, can make a file as large as the JSON body limit. The basename of that path is then echoed into the checkpoint's block reason, which is prompt text. Fix: cut stored paths to a fixed length (512 characters) and the basenames shown in the reason to about 100.
2. **There's no SafeFsExecutor call for a file rename (§10).** The only rename API is `safeRenameDirSync`, which requires `worktreeTrashScope`. Removal can use `safeUnlink`. Fix: say whether the migration rename is a plain `fs.renameSync` (the lint doesn't flag it) or a new executor method.
3. **The sweep trusts a timestamp inside the file and doesn't bound its own work (§6).** A future-dated or unparseable `lastActivity` is never "older than 48 hours", and never the oldest, so such a file survives every sweep. Separately, an authenticated caller can create one file per request between hourly sweeps. Fix: age files by mtime, or treat an invalid or future value as stale. Run the sweep asynchronously in bounded batches.
4. **The standby write path changes (§7, Multi-machine posture).** On a read-only standby with the pool off, today's `set('scope-coherence')` throws. The new tracker writes outside StateManager, so the same write now succeeds. That's harmless here: the files are machine-local and gitignored (`init.ts:982`). But the spec says "a pooled standby may write them for sessions it owns", which is not what the code it describes would enforce. Fix: state that the tracker deliberately bypasses `guardWrite`, and why that's safe.

## Checked and clean

- SHA-256 keys give no path traversal.
- The `.tmp-<pid>` file plus rename can't produce a torn file.
- Prompt-injection reach narrows: each session's reason now shows only its own document reads.
- The unscoped GET leaves out paths.
- Every route stays behind the bearer, under the operator-only CapabilityIndex prefix.
- The bearer in the session-start curl argv follows the existing pattern in both hooks.

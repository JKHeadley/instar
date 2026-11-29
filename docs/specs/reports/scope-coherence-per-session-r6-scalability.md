# Round 6: scalability review of scope-coherence-per-session

**Verdict: MINOR ISSUES** (1 DESIGN, 2 PRECISION)

Source read: `src/core/ClaudeCliIntelligenceProvider.ts:87-174` (instar's own `claude -p` LLM calls pass `--setting-sources user` and use a scratch working directory, so project hooks don't fire for them; the per-process `session_id` key in §2 therefore doesn't create a file per internal LLM call), `src/core/SafeFsExecutor.ts` (async `safeUnlink`), `src/core/installCodexHooks.ts:139`, and the round-4/5 sources.

## Round-5 findings

- **R5-1 (the race understated): resolved.** §3 now gives the real size (N−1 per batch, 10 for a document read). Writing only on change, and moving the cooldown into its own file, make the race smaller as well as describing it.
- **R5-2 (the 400 KB bound): resolved.** 200 is now a retention target held at each sweep, run by a timer that doesn't depend on requests.
- **R5-3 (which files the GET returns past 200): resolved.** It returns newest first, with `truncated: true`.
- **R5-4 (silent failures): resolved.** Sweep errors go to `DegradationReporter`. The standby-refusal case is gone, because the server now deliberately skips the write guard for machine-local files. Hook write failures stay silent, as they are today; that's acceptable.

## Findings

1. **DESIGN: "oldest beyond 200" counts single files, but a session now owns two, and the checkpoint file is always the older one (§1, §6).** `<key>.checkpoint.json` is written only when a nudge is shown, so its modification time lags the counting file by up to the session's whole life. When the cap bites, the sweep removes active sessions' checkpoint files first and keeps their counting files. That deletes `lastCheckpointPrompt`, so the next Stop with depth at 20 or more nudges again inside the 30-minute cooldown. That is a nudge the old rules wouldn't give, which contradicts the spec's "a later nudge, never a false one". The target also means 100 sessions, not 200. **Fix:** group files by key, age each session by the newer of its two files, and evict whole sessions. State the target as 200 sessions (or 400 files). The 48-hour rule should age by the same newest time per session. A cooldown older than 48 hours has expired anyway, so the only harm there is an orphaned file.

2. **PRECISION: the cap at the server's creation points is only half specified (§6, §7, §8).** Only `record` refuses a new file at 200. But `reset`, which "writes both" files, is called by every startup or clear, which makes it the main way the server creates files. It still creates two files for a session that hasn't used a tool yet. A refusal at 200 also implies counting the directory on every request. **Fix:** make a reset of a session with no files a no-op, since a new session starts from zero anyway. That removes most server-side file creation. Count files from the sweep's last listing plus an in-memory counter, not with a `readdir` per request.

3. **PRECISION: the timer's lifecycle isn't stated (§6).** The hourly timer should be `unref()`'d so it never holds the process open on shutdown. A tick should be skipped while the previous sweep is still running (a slow disk, many batches), so two sweeps never overlap and remove the same files twice.

The hot path is now cheap. Reads that aren't design documents write nothing. Implementation tools do one read of at most 4 KB and one temp-write-and-rename. The checkpoint reads two small files. Disk use stays a few hundred KB.

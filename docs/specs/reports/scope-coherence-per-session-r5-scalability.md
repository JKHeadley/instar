# Round 5: scalability review of scope-coherence-per-session

**Verdict: CLEAN for DESIGN.** There are 4 PRECISION findings, and no DESIGN finding sends the spec back.

Source read: `src/core/installCodexHooks.ts` (Codex hook timeouts are 5 s by default; Stop already runs `scope-coherence-checkpoint.js`, line 139), `src/core/SafeFsExecutor.ts` (has both sync and async removal: `safeUnlink` / `safeUnlinkSync`, `atomicWriteFileSync`), `src/core/StateManager.ts:136-160, 276-300` (per-session writes on a standby need the pool to be active), and the round-4 template and route sources.

## Round-4 findings

- **R4-1 (DESIGN, the unscoped GET replays every log in one blocking pass): resolved.** Files are now at most 2 KB, and §7 reads them asynchronously, capped at 200 files.
- **R4-2 (DESIGN, eviction races recreating logs past the cap): resolved by removal.** Hooks never create under a cap or evict any more. Cleanup is server-side only (§6), and a file a hook recreates is just a live session.
- **R4-3 (PRECISION, the line-cap cost on each tool call): resolved.** There are no logs or line caps any more. Each tool call does one read of at most 2 KB plus a temp write and rename.
- **R4-4 (PRECISION, no marker for the hourly sweep): resolved.** The sweep's last-run time is kept in server memory, so it runs once an hour per machine.
- **R4-5 (PRECISION, failed appends seen only on stderr): partly carried over.** See finding 4 below.

## Findings

1. **PRECISION: §3 understates how big the accepted race can be.** "About one action" holds for two hooks colliding. But Claude routinely runs several tool calls in parallel, and each collector starts a fresh node process, so their read-then-write windows overlap. A batch of N parallel calls can lose up to N−1 increments. A lost document read moves the count by 10, not by 1, so it can cause a nudge that shouldn't have happened, one turn early. Leaving the race in place is still reasonable. **Fix:** state the true size ("up to the width of a parallel batch; a lost read shifts the count by 10"). One cheap way to shrink the window is to read the file again just before writing it and apply the change to that copy.

2. **PRECISION: the 400 KB figure in §6 is not a worst case.** The 200-file limit is enforced only at an hourly sweep, which runs only while the server is up. Hooks create files freely between sweeps, and freely while the server is down. A hand-started Claude session that keeps running `/clear` gets a new `session_id` each time. **Fix:** call 200 files "after each sweep" and the size "typically under 400 KB". The real bound is files created per hour (or per outage) × 2 KB, which is still small.

3. **PRECISION: when there are more than 200 files, the spec doesn't say which ones the unscoped GET returns (§7).** Directory listing order is arbitrary, so the summary could change between calls. **Fix:** sort by modification time, newest first, before applying the cap, and return `truncated: true` when files were left out.

4. **PRECISION: some failures stay silent.** A failed write in a hook is swallowed, as today. The new failure cases the spec adds have no signal: the sweep failing, or a standby refusing the route's write when the pool isn't active (`assertSessionWriteAllowed` behaviour, `StateManager.ts:136-160`). **Fix:** report sweep errors through the existing `DegradationReporter`. Have the routes return a clear refusal (409 or 503 with a reason) rather than a generic 500.

New hot-path cost is acceptable. Codex now runs one more node process per tool call (§4) inside the existing 5 s hook timeout; that is about the cost of node starting up, and the file work is under 2 KB. The sweep handles at most a few hundred files of 2 KB each. It should use the async `SafeFsExecutor.safeUnlink` so a slow disk never blocks a route call. The spec doesn't say whether the sweep is sync or async, and async is the safe default.

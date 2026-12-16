# Side-Effects Review — Worktree cleanup: durable writes off the server's event loop

**Version / slug:** `reclaim-async-durable-writes`
**Date:** `2026-12-16`
**Author:** `echo (Small Failures builder session on the Studio)`
**Second-pass reviewer:** `Increasing Throughput (non-author; independent static review of revision 1, CONCUR; independently matched the focused receipt, 20 unit and 4 integration cases passed)`

**Change class:** correction — corrects: observed: the live worktree-cleanup test, which requires the server to never stall for more than 1 s during a cleanup, failed five times between 25 Nov and 16 Dec 2026 with stalls of 1.06 s to 4.5 s (3.19 s on #4737), each time under load; the server-side runner wrote its run record and rows with blocking writes and a blocking flush to disk. — surface: the server-side worktree reclaim runner's durable writes on the event loop

## Summary of the change

The worktree reclaim runner lives inside the server. Its two durable-write seams, `writeDurable` (temp file, write, fsync, rename) and `appendRow` (append, fsync), used `openSync`, `writeSync`, `fsyncSync` and `renameSync` on the server's event loop at the intent record, the intent row, the post-spawn record, every finished record and the consumed-attempts list. One slow fsync on a busy disk blocks every request the server is serving.

1. **Asynchronous seams.** Both seams now return promises and use `fs.promises` with `FileHandle.sync()` and `rename`. Every caller awaits them, so the order is unchanged: the intent record and intent row are durable before the spawn, and a finished record is written before `done` resolves. The temp name is unique per write (`<file>.<pid>.<random>.tmp`) and is removed on failure. The child process keeps its synchronous `appendDurableRow`; the server side uses the new `appendDurableRowAsync`.
2. **Start exclusion.** Revision 0 opened a gap: `startRun` now awaits between its exclusion check and `track()`, so two overlapping starts could both pass. A `starting` flag is taken synchronously before the first await and released in a `finally` only after `track()` has set `current` (synchronously) or the start has failed; `busy()` includes it.
3. **Shared recovery.** Concurrent `recover()` calls share one in-flight recovery. A `recover()` during a start returns `'adopted'` without reading the run record, so the server's boot recovery cannot adopt and track a run that is still being started.

**The one way this could do harm, and why it does not:** a lost ordering guarantee would let a child run without a durable intent, or let recovery misread a run. Every write is awaited at the point the synchronous call used to be, so each durable step completes before the next step starts, as before; only the server's other work may now run during the wait, and the exclusion flag keeps that other work from starting a second run.

**Proportion:** Tier 1. 2 source files, 1 test file, 1 commit plus these records.

## Decision-point inventory

- `startRun` exclusion — modify — taken before the first await, released after `track()` or on failure.
- `recover()` — modify — shared in-flight recovery; `'adopted'` while a start is in progress.
- `writeDurable` / `appendRow` — modify — asynchronous, same durability and order.

## 1. Over-block
None: a start that would have run still runs; a start that overlaps one in progress is refused `busy`, which the reaper already handles as it did for a run in flight.
## 2. Under-block
None: no durability step is skipped; intent is still durable before spawn.
## 3. Level-of-abstraction fit
The change stays inside the runner's existing seams; the reaper and the child are unchanged.
## 4. Signal vs authority compliance
- [x] No — no new authority; the same runner decides the same things.
## 4b. Judgment-point check (Judgment Within Floors standard)
No new judgment.
## 5. Interactions
The reaper reads `busy()` and calls `startRun`; `busy()` is now also true during a start, which is correct. The server calls `recover()` once at boot without awaiting it; it now shares the recovery `startRun` awaits.
## 6. External surfaces
None. File contents and names are unchanged except the temp file name.
## 6b. Operator-surface quality (Operator-Surface Quality standard)
No operator surface.
## 7. Multi-machine posture (Cross-Machine Coherence)
Per machine, as before; the run files are local state.
## 8. Rollback cost
Low; revert restores the blocking writes.

## Migration parity
Existing machines receive it on their next instar update; no migration. A temp file left by an older version keeps its old name and is not read by anything.

## Tests and thresholds
The live test tests/integration/agent-worktree-reclaim-live.test.ts is unchanged, including its 1 s event-loop limit and its freshly built child. New unit cases in tests/unit/agent-worktree-reclaim-runner.test.ts: durable writes complete with under 1 s of event-loop delay while a synchronous fsync is made to block 1.5 s (expected to fail on the base because the base calls the synchronous fsync; not run there); a failed write returns false and leaves no temp file; a second start during each of the three awaited writes refuses `busy` with exactly one spawn, and a concurrent `recover()` returns `'adopted'`; a failed start releases exclusion. The existing cases' `tick()` now also awaits the fake seams' pending writes. Focused screen: 20 unit and 4 integration cases passed (receipt matched independently by Increasing Throughput).

## Unverified, stated plainly
That fsync was the whole cause of every sighting is not proven; part of a stall under extreme load can be CPU starvation, which this does not remove. It removes the blocking disk calls the test was catching.

## Revision 1
Increasing Throughput found that revision 0's awaits let two overlapping starts both pass the exclusion check and that `busy()` stayed false during the writes. Revision 1 adds the start flag, the shared recovery, and the held-write and failed-start tests.

## Seen before

- **Searched:** the local-verify run logs and journal for failures of tests/integration/agent-worktree-reclaim-live.test.ts; the runner's git history; the reaper spec docs/specs/reaper-removal-out-of-process.md.
- **Found:** 2026-11-25 (two failures, 4.52 s and 2.24 s), 2026-12-12 (2.06 s), 2026-12-16 (1.06 s, and 3.19 s on #4737); each passed when run again alone. The removal itself was already moved out of the server by the reaper work; these writes were the part left on the server's event loop.
- **Differs:** earlier sightings were rerun and passed; this removes the blocking calls the test was catching instead of rerunning.

## Conclusion
The server no longer flushes to disk on its event loop during a worktree cleanup, and overlapping starts stay excluded.

## Second-pass review

Increasing Throughput, independent non-author reviewer, 16 Dec 2026: CONCUR on revision 1 over main a0e317f7. Static review; the focused screen receipt was matched independently.

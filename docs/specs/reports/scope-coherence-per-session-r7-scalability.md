# Round 7: scalability review of scope-coherence-per-session

**Verdict: CLEAN** (0 DESIGN, 3 PRECISION)

## Round-6 findings

- **R6-1 (DESIGN, eviction by single file deleting a live cooldown): resolved.** §6 now evicts whole sessions, aged by the newer of their two files. The 48-hour rule uses the same per-session age.
- **R6-2 (PRECISION, the cap not covering reset): resolved.** A reset never creates files (§1). Only a counted change or a shown checkpoint creates them. `record` counts from the last listing plus an in-memory counter, not a directory read per request.
- **R6-3 (PRECISION, the timer's lifecycle): resolved.** The timer is `unref()`'d and skips a tick while a sweep is still running.

## Findings

1. **PRECISION: a leftover sentence contradicts the new target (§6, Bounds).** "More than 200 sessions active within 48 hours on one machine would be unusual" contradicts the 1,000-session target and the 836 transcripts the spec itself measured in 48 hours. **Fix:** change it to 1,000, or delete it.

2. **PRECISION: the spec makes the deletions yield, but not the sweep's listing (§6).** At the target, the sweep lists and stats about 2,000 files before it deletes anything. If that is done with `readdirSync` and `statSync`, it holds the event loop for tens of milliseconds, more on a slow disk, which is the stall the batched unlinks were meant to avoid. **Fix:** say the listing and stats use `fs.promises`, or are batched with the same yield.

3. **PRECISION: the in-memory counter sees only files the server creates (§6, §7).** Hooks create files directly, without going through `record`. Between sweeps, the "1,000 sessions" refusal at `record` therefore undercounts and only loosely bounds the server's own creations. That is harmless, since 1,000 is a retention target held at each sweep, but the spec should say so plainly rather than imply it is a hard ceiling.

The hot path is still cheap. A changing hook call does one read of at most 4 KB, one re-read before the rename (§3), and a temp write plus rename. Reads that aren't design documents write nothing. Disk at the target is about 4 MB, since the checkpoint files are a few hundred bytes. The unscoped GET stats the collector files asynchronously and reads at most 200 of them. Nothing here grows without bound or blocks a request path.

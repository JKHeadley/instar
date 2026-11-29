# Round 8: scalability review of scope-coherence-per-session

**Verdict: CLEAN** (0 DESIGN, 1 PRECISION)

## Round-7 findings

- **R7-1 (leftover "200 sessions" sentence): resolved.** The Bounds text now says 1,000 is held at each sweep.
- **R7-2 (blocking listing): resolved for the listing.** §6 says the listing uses `fs.promises`. The stats that follow are the subject of finding 1.
- **R7-3 (the counter missing hook-created files): resolved.** The spec now says plainly that 1,000 is a target held at each sweep, not a hard ceiling.

## Changes since round 7, checked

- **Collector file deleted first on eviction (§6):** correct for scale. A failure can leave an orphaned checkpoint file, but never a count without its cooldown. The orphan is a few hundred bytes and the next sweep removes it. The accepted race, where a collector write recreates a file during an eviction, only meets sessions that have been idle for 48 hours or are the oldest beyond 1,000. That is a long-tail case, and the spec states it.
- **Collector skips headless sessions (§1):** this reduces growth. Job sessions are the high-volume source on a busy agent, and they no longer create files, so the 1,000 target has more room than the 836-transcript measurement suggests.
- **Sweep errors kept out of `DegradationReporter` (§6):** the spec's stated reason holds in the source. `DegradationReporter.ts:851` submits every event to the feedback system whether or not `internalOnly` is set. `internalOnly` gates only remediation (573, 630, 1110) and the Telegram alert (888). Keeping a self-healing sweep out of the upstream queue is right. The counter on `GET /scope-coherence` lives in memory and resets on restart. That's acceptable for a signal that fixes itself.

## Finding

1. **PRECISION: §6 says only the listing is async, but the sweep also needs each file's modification time (§6).** At the target that is about 2,000 `stat` calls. Done with `statSync`, they would hold the event loop that the async listing and batched unlinks are protecting. **Fix:** say "listing and stats use `fs.promises`".

Nothing else in the scalability lens remains. Ordinary reads write nothing, a changing call writes one file of at most 4 KB, disk at the target is about 4 MB, and no request waits on a directory scan.

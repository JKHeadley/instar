# Side-Effects Review — the episode digest index is built in the background at boot

**Version / slug:** `episode-index-warm-at-boot`

**Change class:** correction — corrects: observed: the Studio server log at 05:40:36 PT on 12 Dec 2026 recorded working-memory slow assemble 20947ms with episodes=20945, the first theme query after the 05:36 restart, while health probes went unanswered for 8 s — surface: the EpisodicMemory digest index after a restart

## Summary of the change

- `src/memory/EpisodicMemory.ts`: new `startIndexWarmup()` (idempotent) builds the digest index with `fs.promises` (readdir, stat, readFile one file at a time), so the event loop turns between files. While it runs, `refreshDigestIndex` leaves never-indexed folders to it for a cross-session query (theme, significance, time range); a query with the recent-folder cutoff (`getRecentActivity`) still reads recently modified folders synchronously, as before. A folder already indexed is refreshed as before. A folder's async listing is published only if nothing changed while it was read: the cache entry is still the one captured before the read (no synchronous install or eviction) and a fresh stat shows the folder with the same mtime; otherwise it is skipped and the synchronous path lists it afresh, so a stale listing never overwrites a newer one or re-adds a deleted folder. A folder the warm-up cannot read is left to the synchronous path. Bounded: past 2 minutes queries stop deferring even if a read never settles, and the pass stops at its next folder. The index entry builder is shared (`indexEntry`), byte-for-byte the same fields.
- `src/commands/server.ts`: one line at boot, before the working-memory assembler is built: `startIndexWarmup()` on the sentinel's EpisodicMemory.
- `tests/unit/episodic-memory-index-warmup.test.ts` (300 digests in 60 folders): a theme query during the warm-up reads no never-indexed digest with readFileSync; the warm-up lets a setImmediate run before it finishes; once warm, theme answers equal a cold synchronous instance and filtering reads no file; a digest written during the warm-up is found after it; recent activity during the warm-up still finds a recent folder; a digest appended while a folder's read is paused is kept; a folder deleted while its read is paused is not re-added and queries do not throw; a transient read failure leaves the folder to the synchronous path; a read that never settles stops deferring at the bound; the start is idempotent.

## Decision points
1. Background build, not a persisted index (Chief 05:46 preference): no new file format to keep in step with the digests, nothing to trust over them.
2. During the warm-up a cross-session theme query answers from the folders indexed so far. Harm prevented: a 21 s main-thread hold. Cost: for the first seconds after a restart, a theme lookup can miss older summaries; recent activity is complete.
3. Recent-cutoff queries keep the synchronous read of recent folders: those are few, and they are what a session start needs.
4. Publish guard and bound (non-author HOLD 05:53): harm prevented, an older async listing overwriting a newer synchronous one or re-adding a deleted folder (whose digests would then fail to read), and a never-settling read leaving broad queries deferred for good.

## Fit
One method, one guard line, one boot line. No change to digests, to the write path, or to warm behaviour.

## Signal vs authority
Working memory is context, not a decision; nothing is gated on it.

## Multi-machine posture
Per-machine, in-memory only. Nothing replicated changes.

## Rollback cost
Remove the boot line; without a warm-up every path is exactly as before.

## Self-action

unbounded-self-action: n/a. The warm-up is one bounded pass over the folders that exist at boot; no timer, no retry.

## Seen before

Searched: EpisodicMemory digest index | working memory slow assemble episodes (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-12-12 ruling the Chief ruling log (+: 05:40-05:43 stall: the freeze record (h27, #4611) is NOT in the Studio's build (arrive…); 2026-11-21 memory lesson_freeze_fix_reviews_never_converge_on_rewritten_delete_path.md (Six strict codex rounds on the conversation-list freeze fix (PR 3598) each found a new wa…); 2026-12-12 ruling the Chief ruling log (CORRECTION (mine): no Studio memory hold was live (Stewardship 01:04: verifierHold null, …); 2026-07-02 memory finding_fseventsd_110gb_bloat_swap_exhaustion.md (RECURRING (2026-07-02, 2026-08-02) laptop resource crisis — fseventsd balloons to ~100GB …)
Differs: the stall cars of 9 Dec (#4504 and a68d043d) added the in-memory digest index and the skip of old folders, which made warm queries cheap. The index still started empty at every restart, so the first theme query rebuilt it from every digest on the main thread. This change builds it in the background at boot and keeps queries off never-indexed folders until then.

## Second-pass review

**Reviewer:** Identity and Security Levels (echo-identity-and-security-levels), an independent session that wrote none of this change, 12 Dec 2026 05:56 PT: CONCUR on tree 2c21248a after one HOLD (05:53, the reversed publish guard and an unbounded deferral), answered in this tree. It confirmed that the publish guard checks cache identity on both sides of the fresh directory stat, and that the two-minute bound restores normal query behaviour even if an async read never settles. Its note, kept here: the bound stops query deferral but does not cancel the outstanding read, and cold synchronous reads can resume after the bound. The Mini screen carries the behavioural evidence.

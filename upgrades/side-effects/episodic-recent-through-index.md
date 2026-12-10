# Side effects: episode recent activity through the index (stall car 13)

Stall audit patch 55 (`.instar/state/handoffs/quota-burn/echo-burn-sync-io-audit/patches/`), re-cut against main a68d043d because the patch 17 that landed in #4490 keeps the digest index in memory only (no `digest-index.json`), while 55 was cut on a version that saved it. The re-cut carries only 55's own changes. Review on file: REVIEW-55 (land as is), with the reviewer's guard line included (a digest with no `themes` array indexes as having none).

## Summary
After stall car 1, `GET /context/working-memory` (every session start and compaction recovery, main thread) still read every digest in every session folder touched in the last 24 hours to return 10: 959 synchronous file reads per call on 9 Dec. Each `saveDigest` also dropped its session's index entry, so the next theme query re-read that whole folder. Now `getRecentActivity` filters on the index and reads only the digests it returns, and a save marks its entry stale (mtime -1) so the next query reads only the new file.

## Over-block
None.

## Under-block
A digest file with no `themes` array is indexed as having no themes, so it never matches a theme query, where before every theme query threw on it. None exists on the Studio today (0 of 10,908 counted by the audit).

## Fit
One file, `src/memory/EpisodicMemory.ts`: the index upkeep that lived in `loadMatching` is now the private `refreshDigestIndex`, used by `loadMatching` and `getRecentActivity`. No public signature changes.

## Signal and authority
No new authority or config.

## Data and state
Reads only. The index is in memory, as on main. Digest files are write-once; nothing is written or deleted by this change.

## Rollback
Revert this commit.

## Screen

Mini focused screen mstall13 run-413 on main a68d043d (Turns 0e8c4373): 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none', tsc 0, lint 0.

## Second-pass review

**Reviewer:** Increasing Throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message 24af8cc3, harm-only, one round: "CONCUR. The recent query selects from the in-memory metadata index, then reads only the returned digest files; new saves invalidate the cached folder entry even within the same mtime tick. A removed file is not served from cached contents: this index stores metadata only, and the result path reads the file itself. I found no named data-loss or wrong-context harm in this patch."

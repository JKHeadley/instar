# Side effects: journal serve early stop (stall car 5)

Stall audit patch 03 (`.instar/state/handoffs/quota-burn/echo-burn-sync-io-audit/patches/`), one non-author review on file (REVIEW-05-03-02: land after fix; the fix, test cleanup through SafeFsExecutor, is in the patch).

## Summary
`buildServeBatch` read and parsed every own journal stream file whole (current file about 10 MB plus archives up to 64 MiB each) per peer request per kind, then kept only entries newer than the peer's position. It now stops walking files once it reaches that position.

## Over-block
None.

## Under-block
None. The entry that stopped the read is still returned, so the rotated-out position signal (`oldestRetainedSeq`) is unchanged: a position that rotated out is never met and gets the same full read as before.

## Fit
An optional `stopAfter` test on `readTailTolerant`, used by one caller.

## Signal and authority
No new authority or config.

## Data and state
Reads only.

## Rollback
Revert this commit.

## Screen

Mini focused screen mstall5c (Turns 39fb5e73): 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none', tsc 0, lint 0.

## Second-pass review

**Reviewer:** Increasing Throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message da5db418, harm-only, one round: "CONCUR. The early stop retains the first entry at or below fromSeq, then stops older files; if that boundary is not present because it rotated out, the full retained range is still read and oldestRetainedSeq is computed as before. The tests cover current-file, archive-boundary, and rotated-out cases. I found no named data-loss or wrong-peer harm."

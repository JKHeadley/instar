# Round 13: scalability review of scope-coherence-per-session

**Verdict: CLEAN** (0 DESIGN, 1 PRECISION)

Source checked: `src/core/SafeFsExecutor.ts:607-617` (`safeRmdirSync` calls `fs.rmdirSync`, records an audit row of `allowed` or `denied`, and rethrows on error).

## Changes since round 12, checked

- **A leftover `local/` is swept by age only, never by the cap:** this is still bounded. On a paired machine, `local/` holds at most 48 hours of writes from any still-unpaired machine. That unpaired machine applies the 1,000 cap to `local/` as its own directory.
- **The pool merge is grouped by machine id, with a `truncated` flag per machine:** this is bounded at about 200 entries per machine. Only answers in the documented shape are merged. The response grows with the number of pool machines, which is small.
- **A reset sets `lastActivity`:** the reset rewrites files that already exist, so it adds no files and no growth. Because the sweep ages by modification time, a reset keeps a session alive exactly as long as any other write does.
- **`safeRmdirSync` without `recursive`:** this is right for safety. See the one finding.

## Finding

1. **PRECISION: calling `rmdir` on a non-empty directory every hour makes an endless stream of denied rows (Multi-machine posture).** The spec keeps a retired machine's directory alive if it holds a file outside the name filter. `safeRmdirSync` doesn't check first. It calls `fs.rmdirSync`, gets `ENOTEMPTY`, writes a `denied` audit row and throws (`SafeFsExecutor.ts:611-615`). Every hourly sweep then adds one denied audit row and one sweep error per such directory, forever. The cost per row is small, but it never stops, and it puts a known non-event into the destructive-operations audit trail. **Fix:** call `safeRmdirSync` only when the sweep's own listing shows the directory empty. Count "kept: holds foreign files" once per sweep as a skip reason, not as an error.

Nothing else in the scalability lens remains. The hot path, the disk bounds (about 4 MB per active machine, plus the accepted leftover for a replaced machine that was never revoked) and the async, batched, one-at-a-time sweep are unchanged from round 12.

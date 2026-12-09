# Side effects: sweep, message store and job history stall fixes (stall car 7)

Stall audit patches 15, 18b and 14 (`.instar/state/handoffs/quota-burn/echo-burn-sync-io-audit/patches/`), one non-author review on file (REVIEW-15-18-14: 15 land after fix, the fix lives in patch 00 of car 4; 18 and 14 land as is; 18b yields the same MessageStore.ts blob as 18 on main after PR 4446). Requires car 4 (patch 00, `SafeGitExecutor.read`).

## Summary
15: the sweep on every autonomous done-claim, run end and ratify step ran sync git per worktree for its whole 10 s budget on a 480-worktree agent; it now awaits each call, one sweep at a time. 18b: `queryOutbox`/`getStats` read and parsed every store file (4,820) synchronously and cleanup stat-ed 48,767 archived files; both are now async. 14: job history rebuilt a Map over 118,678 rows on every query/stats call; it now reuses it while the rows are unchanged.

## Over-block
None.

## Under-block
15: sweeps are queued one at a time behind a module-level promise (same serial order the blocked thread gave); `gh` corroboration stays synchronous (separate module, not changed). 18b: corrupt store files produce one count-only warning; the outbox read is no longer an atomic snapshot; PR 4446's `message-store-housekeeping` timing record is no longer produced because its sync calls are gone. 14: none; `query()` still returns one row per run id (checked against car 4's patch 30).

## Fit
Each change stays in its module: ScopeAccretionSweep + its route callers, MessageStore, JobRunHistory.

## Signal and authority
No new authority or config.

## Data and state
18b cleanup deletes only files older than 30 days, as before, now audited as safeUnlink. Nothing else written or deleted.

## Rollback
Revert this commit; the sync paths return.

## Screen

Mini focused screen mstall7 (Turns 21b49848), screened as a diff on car 4's tree: 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none' (tsc and lint clean).

## Second-pass review

**Reviewer:** Machine Stewardship (echo-machine-stewardship, a peer session, not the author's subagent). CONCUR, message 855caeef, harm-only, one round: "Car 7: CONCUR. I found no message-loss or job-history data-loss harm. The async outbox/stats path reads the same message JSON files and skips corrupt files as before; file replacement is atomic, and the disclosed non-atomic snapshot can yield ordinary mixed-time statistics but cannot delete or misroute a message. Cleanup keeps the same 30-day .json retention. The dedup cache is invalidated on append/rewrite and query sorts a filtered copy."

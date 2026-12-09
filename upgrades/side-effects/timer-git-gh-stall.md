# Side effects: timer git/gh stall fixes (stall car 4)

Stall audit patches 00, 34, 30 and 05 (`.instar/state/handoffs/quota-burn/echo-burn-sync-io-audit/patches/`), each with one non-author review on file (REVIEW-15-18-14 for the read method in 00, REVIEW-34-33-32, REVIEW-30-24-25, REVIEW-05-03-02). The review fixes (00 settles a read whose pipe is held after git exits; 05 updates the wiring test that asserted the removed sync runner) are in the patches.

## Summary
`SafeGitExecutor.read` (awaited, built on `readStream`, same checks, guard, audit and timeout kill) lets the orphaned-work scan list worktrees without blocking (measured 174 calls, 199.7 s blocked in 2.5 days, worst 7.8 s). The CI poller uses the existing async gh runner (measured 25 s blocked in 3 days, ceiling 15 s per hang). The supervision census skips finished, recorded runs instead of 5,000 lookups every 30 s.

## Over-block
None.

## Under-block
34: a failed worktree listing reports `git exited 128` instead of Node's `Command failed: ...` in its error text; the decision is the same. 05: the repo name is resolved once per process and reused (a null result is retried). 30: a run outside the newest 5,000 rows while still pending is not reconciled, as on main today (decision 5 in the audit README; not changed here).

## Fit
The read sits beside `readSync` in the executor; the sentinel gains one optional dep; the poller's tick becomes async with its `running` guard held across the await; the census memo lives in the store.

## Signal and authority
No new authority, config or blocking path.

## Data and state
No records written or deleted. The census memo is in memory.

## Rollback
Revert this commit; the sync paths return.

## Self-action

unbounded-self-action: n/a. The flagged call is child.kill(SIGKILL) on a git read whose output passed maxBuffer: a one-shot bound on one child process this call started, the same bound the synchronous read had; it does not re-trigger. The poller interval is unchanged (now awaits the async tick).

## Screen

Mini focused screen mstall4 (Turns 21b49848): 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none' (tsc and lint clean).

## Second-pass review

**Reviewer:** Increasing Throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message 51f7ccb4, harm-only, one round: "Car 4: CONCUR. The awaited SafeGitExecutor read uses the guarded readStream path, caps output and settles after git exits even if a descendant keeps the pipe open; the poller handles async errors within its fail-open tick. I found no named machine-down or lost-output harm in this diff."

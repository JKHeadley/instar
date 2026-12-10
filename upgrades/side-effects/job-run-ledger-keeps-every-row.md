# Side effects: job run ledger keeps every row (stall car 15)

Stall audit patches 46, 51 and 52 (`.instar/state/handoffs/quota-burn/echo-burn-sync-io-audit/patches/`), one non-author review on file for each (REVIEW-46-47: land with its two fixes, which are in this tree; REVIEW-51-52: land with its fix, which is in this tree). Patches 49, 50 and 53 were considered for this car and dropped (see the car README).

## Summary
Harm prevented: job run data lost. (1) Every server start rewrote the 75 MB ledger in place to drop a few hundred duplicates; a start killed during that write (the supervisor kills slow starts) left a truncated ledger. (2) `instar job history`, `continuity` and `handoff` built their own `JobRunHistory`, whose start-up rewrite could replace the ledger under the running server and lose any row the server appended meanwhile: a lost started row makes the completion a no-op, a lost completed row turns a finished run back into pending. (3) After another process appended a handoff, the server's next append stamped its cache as covering the whole file, so the handoff was never read and the run's completion row then erased it for good. Also: the server loaded and held the ledger twice, and the 1.2-2.0 s rewrite at each start held the main thread before listening.

## Over-block
None.

## Under-block
Duplicate rows stay in the file until they exceed a tenth of the rows; every reader already de-duplicates in memory, so no answer changes. The `Compacted N duplicate entries` log line now appears only on starts that rewrite.

## Fit
`src/scheduler/JobRunHistory.ts` (threshold, atomic temp-and-rename rewrite, stale temp removal, `skipCompaction` option, `<`/`>` sort on ISO `startedAt`, `appendLine` cache check), `src/commands/server.ts` (`IntegrationGate` gets `scheduler.getRunHistory()`), `src/commands/job.ts` (three constructions pass `{ skipCompaction: true }`).

## Self-action
File removal: at start, `compact()` removes `job-runs.jsonl.tmp-*` files in the ledger directory that are more than a minute old (left by a start killed mid-rewrite), and removes its own temp file if its write or rename fails, both through `SafeFsExecutor.safeRmSync`. Only those temp names are matched; the ledger itself is never removed. One rename of the temp file over the ledger. One notify-style call: a failed temp write is reported through `DegradationReporter` and start continues without compacting. No kill, refresh, spawn or retry is added.

## Signal and authority
No new authority or config.

## Data and state
Rewrites `job-runs.jsonl` less often, and atomically when it does. The rewritten file gets a new inode and default mode.

## Rollback
Revert this commit.

## Screen

Mini focused screen mstall15 run-430 (Turns d35e98ff): 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none; real-Chrome 0.' tsc 0, lint 0.

## Second-pass review

**Reviewer:** Machine Stewardship (echo-machine-stewardship, a peer session, not the author's subagent). CONCUR, message 04ace18b, harm-only, one round: "CONCUR. The CLI history/handoff readers skip compaction, while the server holds the single-instance lock before constructing the shared ledger writer. Stale-temp cleanup is prefix-scoped and age-gated; the append-cache invalidation avoids hiding foreign rows. I found no remaining row-loss or temp-cleanup harm in the normal path."

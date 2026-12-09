# Side effects: phone poll and journal re-fold stall fixes (stall car 8)

Stall audit patches 32, 33, 35 and 36 (`.instar/state/handoffs/quota-burn/echo-burn-sync-io-audit/patches/`). Reviews on file: REVIEW-34-33-32 (32, 33 land as is), REVIEW-36-35-37 (35 land as is; 36 land part only, and the patch file is already trimmed to the ConversationUnreadService hunks and its test, no AgentServer hunk).

## Summary
35: `GET /mobile/conversations` (median 455 ms, worst 3.3 s measured) rebuilt the Work Board hidden-card Set once per row and read the journal up to 4 times per call. 36: unread counting stops copying up to 600 rows per topic through the authorship join. 32: pool topics read stops folding the Chief of Staff journal for a fallback title; owned-repos read stops re-reading its own stream after each write. 33: overload-shed tick refreshes the pin view once per tick instead of per topic and session.

## Over-block
None.

## Under-block
36 (part only): with today's wiring the history source never returns null, so the new null handling is inert. 32: unresolved pool topics get their fallback title from the last fold. Results are otherwise the same.

## Fit
Each change stays at its call site: the conversation list route wiring in AgentServer, ConversationUnreadService, the pool read routes, OverloadShedPlanner.

## Signal and authority
No new authority or config.

## Data and state
Reads only; nothing written or deleted.

## Rollback
Revert this commit.

## Self-action

unbounded-self-action: n/a. No new trigger: pinFoldView.refresh() runs at most once per overload-shed tick (memoised in shedTick) inside the existing interval, and the quietScanner.refresh() line is the existing call moved inside a try/finally. Neither re-arms or reacts to its own output.

## Screen

Mini focused screen mstall8 (Turns 21b49848): 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none' (tsc and lint clean).

## Second-pass review

**Reviewer:** Machine Stewardship (echo-machine-stewardship, a peer session, not the author's subagent). CONCUR, message 33d4d49f, harm-only, one round: "Car 8: CONCUR. The cached unread result is keyed to the stored read position and Telegram revision; when the source is missing it returns the existing unknown/unread presentation, and the current wiring returns an array, so the new null path is inert. The hidden-card set and Chief project-title caches only reduce repeated reads within a turn or for two seconds. The refusing-peer stamp is still updated in memory every tick, and the admission check still rejects peers that are refusing now; the throttle changes only disk persistence. I found no wrong conversation state or overload refusal harm."

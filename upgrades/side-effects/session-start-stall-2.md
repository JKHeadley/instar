# Side effects: session-start and Needs-you stall fixes (stall car 2)

Stall audit patches 54, 31, 24 and 25 (`.instar/state/handoffs/quota-burn/echo-burn-sync-io-audit/patches/`), each with one non-author review on file (REVIEW-54-53, REVIEW-31, REVIEW-30-24-25); the two review fixes (54 playbook terms, 25 UUID guard) are in the patches.

## Summary
Four targeted changes cut main-thread work on routes hit at every session start, compaction recovery and Needs-you poll. Results stay the same except where listed below.

## Over-block
Patch 54: at session start the query is the topic number alone, so knowledge and people entries that matched only the words "topic" or "session-start" are no longer injected. Playbook items triggered on `session-start` still reach new sessions (review fix, covered by a test). A user prompt containing the exact token `session-start`, `compaction-recovery` or `context-restoration` loses that token as a search term.

## Under-block
Patch 31: while the Chief of Staff journal is unchanged, `GET /chief-of-staff` can be up to 10 s old in inputs from outside the journal (clock-derived lease state, loop health, config). Any journal write rebuilds it at once. Patches 24 and 25 return identical results.

## Fit
Each change stays inside the function that did the work: the working-memory term extractor, the Chief of Staff projection memo, the document fold ordering, and the conversation document list.

## Signal and authority
Adds no new blocking authority and no new config. Patch 54 adds one `console.warn` line when a working-memory assembly takes over 1 s (term count only, never the prompt).

## Data and state
No records are written, moved or deleted. The memos are in memory and live at most one pass or 10 s.

## Rollback
Revert this commit; the previous code paths return with no data to clean up.

## Screen

Mini focused screen mstall2 (Turns e69e06f2): 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none' (14383/14386, 0 failed, tsc 0, lint 0).

## Second-pass review

**Reviewer:** Increasing Throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message 6dc1d78a, harm-only, one round: "CONCUR. The document-list fast path skips non-UUID and non-primary documents before the team access lookup; the existing path also returns only documents whose primary matches the requested conversation, so I found no cross-conversation visibility regression. The fold-order rewrite preserves the prior dependency and cycle ordering, with a reference-order comparison test. I found no named data-loss or machine-down harm in this car."

# Side-Effects Review — Merge hand-off: bounded re-reads and re-offers on a slow path to GitHub

**Version / slug:** `merge-read-reoffer`
**Date:** `2026-12-14`
**Author:** `echo (Small Failures builder session on the Studio)`
**Second-pass reviewer:** `Gap Fixes Go Live (non-author; read revision 4 in full); Increasing Throughput (non-author) read revisions 0-3`

**Change class:** correction — corrects: observed: on 14 Dec a green, recorded group on current main sat unmerged for about eleven minutes (first hand-off 07:02:40, merged 07:14:03 PT) while the Studio's path to GitHub was slow (4-6 s TLS handshakes from about 07:01 to 07:12 PT): its hand-off failed reading main, the one automatic re-offer per head was spent, the re-offer failed on an unclassified checks read, and the opening PR read of a later pass failed once with gh's error text discarded; the same gap held another green for 51 minutes on 9 Dec — surface: scripts/safe-merge.mjs (the opening PR read), src/monitoring/MergeRunner.ts (which failed-read results keep a category), src/localVerify/handoffReadRetry.ts and src/localVerify/LocalVerifyService.ts (the re-offer budget and which read failures may use it), and their tests
**Counted limit changed:** merge hand-off read re-offers per PR head 1 -> 3; tests that assert the old value: tests/integration/local-verify-routes.test.ts (missed at first, failed #4709, fixed in revision 4); tests/unit/localVerify/handoffReadRetry.test.ts, tests/unit/localVerify/strandedGreenReoffer.test.ts and tests/unit/localVerify/LocalVerifyService.test.ts (updated in revision 0); tests/e2e/local-verify-lifecycle.test.ts asserts zero ended re-offers only, unaffected; search used: `git grep -l -E 'HANDOFF_READ_RETRY|budgetPerHead|transientHandoffRetried|readRetries|readRetryEnded|merge-handoff-retry|armHandoffReadRetry|handoff-retry' <tree> -- tests` (unit, integration, e2e and helpers).

## Summary of the change

Three small parts, one purpose: a green run whose hand-off fails only because a read of GitHub failed is offered again, a bounded number of times, instead of waiting for a person.

1. **The opening PR read retries.** safe-merge's first read (`gh pr view`) now uses the same short, bounded retries the checks read already has (5 s, then 10 s), strictly inside the merge deadline: a wait starts only when it ends before the deadline, so no read happens after it (its own small loop, readOpeningWithRetry; the checks read's existing helper is unchanged). Nothing is merged before this read succeeds.
2. **A failed opening read keeps a category.** The runner already kept a fixed category (an HTTP status, a named network code, or `unclassified-read-error`) for `refused:contexts-unverifiable`; it now does the same for `error:pr-unreadable`. Never gh's raw text, which can carry a URL or a token hint.
3. **Three re-offers per PR and head, not one.** The service already re-offered a green once after a read failure before any merge call, waiting for the next successful status reconciliation of the head (proof that its own GitHub reads work again) and going through the full ordinary hand-off with every gate. The budget is now three per PR/head, shared across every read cause and both retry paths, still spent when armed (an entry that expires, is evicted or is invalidated has used its slot), still expiring after ten minutes. `refused:contexts-unverifiable` and `error:pr-unreadable` join the reasons that wait this way, but only when their kept category says the read itself failed (a transient HTTP status, a named network code, or an unclassified read error); a definite answer such as 403, or no category, is never re-offered, as on main. The older 30 s timer re-offer for a named transient CI-context failure stays, but only as the FIRST re-offer; any later one waits for a successful reconciliation.

**The one way this could do harm, and why it does not:** a failure AFTER a merge call was sent, or one whose position relative to the merge call cannot be told, must never re-offer. The two added reasons are printed by safe-merge before any merge call: it prints them and exits, and its merge helper (`mergeAndConfirm`) ends the process on every path (merged, unconfirmed, confirmation unreadable, refused, closed, already merged), so no read failure can be printed after a merge call. Every after-the-call outcome (`error:merge-unconfirmed`, `error:confirm-unreadable`) and every outcome of unknown position (`timeout`, `error:handoff`, `error:no-result-line`, `refused:checks-timeout`, `error:post-run`) stays outside the retryable set; tests assert each is never re-offered, even with acted false.

**Proportion:** Tier 1. 4 source files (one wrapped call, one condition, one constant and two reasons, the budget counter), 4 test files changed and 1 integration test added, 1 commit.

## Decision-point inventory

- safe-merge opening PR read — modify — read again on failure, bounded by two short waits and the deadline.
- `parseResultDetail` — modify — also keeps a category for `error:pr-unreadable`.
- `RETRYABLE_HANDOFF_READ_REASONS` — modify — adds the two pre-merge-call read failures.
- per-head re-offer budget — modify — one becomes three; the 30 s timer path is used only for the first.

## 1. Over-block
None: nothing that merged before is held.
## 2. Under-block
None: a re-offer goes through the ordinary hand-off with every gate and a fresh current-base proof; it can only merge what the gate allows today. A GitHub that never reconciles fires no re-offer.
## 3. Level-of-abstraction fit
Each part sits where its decision already is: the read in safe-merge, the category in the runner's result parser, the budget in the service's existing re-offer store.
## 4. Signal vs authority compliance
- [x] No — when to ask again, never whether a merge is allowed.
## 4b. Judgment-point check (Judgment Within Floors standard)
No new judgment.
## 5. Interactions
The budget is shared by the stacked re-offer, the 30 s CI-context re-offer and the status-reconciled re-offer, as before. The scheduled line now names `attempt` (1 to 3) and `maxAttempts` (3), and the exhausted line names `attempts`, so the journal shows how often a second and third re-offer are used. Worst case per PR/head: three more hand-off attempts, each after a successful reconciliation, never a new test run.
## 6. External surfaces
GitHub reads: up to two more `gh pr view` calls per failing hand-off, and up to two more hand-offs per PR/head during a read outage.
## 6b. Operator-surface quality (Operator-Surface Quality standard)
No operator surface; journal lines only.
## 7. Multi-machine posture (Cross-Machine Coherence)
The budget is per service process, as before; only the lease holder arms a re-offer.
## 8. Rollback cost
Low; revert restores one re-offer and the single opening read.

## Migration parity
Existing machines receive all of it on their next instar update; no migration. The service runs the installed package's own `scripts/safe-merge.mjs` (src/core/installedSafeMerge.ts: `<package>/scripts/safe-merge.mjs`, beside `dist/`; `scripts` is in package.json `files`), and the runner and service code ship in `dist/`. The merge script's hash is computed at run time from its import closure, not pinned in source, so nothing else changes with it.

## Unverified, stated plainly
gh's own connect and TLS-handshake time limits were not read from gh's source; they are believed to be Go's defaults (30 s dial, 10 s TLS handshake). This change does not depend on them.

## Revision 1
A test that marks a head's budget as spent still cast the counter to the old set and called add on it; it now sets the count to the budget. The 30 s timer re-offer for a classified CI-context failure is main's existing behaviour, unchanged in what reaches it (same HTTP and network list); it now spends one of the three slots at arming, so during a slow spell it can use one slot without a reconciliation, and it still passes every gate. Every re-offer this change newly makes possible (unclassified reads, pr-unreadable, and the second and third for every reason) waits for a successful reconciliation and expires at ten minutes.

## Revision 2
The reader found two places where revision 0 went beyond the ruling: a merge-script read failure with a definite HTTP answer (403) or no category entered the new re-offer path, which main never re-offered; it is now kept only for a failed-read category, and both tests agree. And the opening read's retries could read after the deadline (the shared helper checks it only before a wait); the opening read now has its own loop that starts a wait only when it ends before the deadline, with fake-clock unit tests and CLI tests that time the run.

## Revision 3
The reader found that a sleep can overrun: with 5001 ms left, a 5000 ms wait that overran by 2 ms would read after the deadline. The loop now reads the clock again after the wait and stops at the deadline; fake-clock tests cover the overrun and assert no read starts at or after the deadline for a range of deadlines and overruns.

## Revision 4
The published run failed one integration case, tests/integration/local-verify-routes.test.ts, 'a retry that fails again is exhausted': it still expected one re-offer per head, while this change gives three. The case now fails three re-offers, each after a fresh successful reconciliation, expects four hand-offs in all, the head exhausted, and no fourth re-offer on a later reconciliation. Only that test file and this record change; the source is unchanged. The author's search for tests that use the budget covered tests/unit only.

## Seen before

- **Searched:** the local-verify journal for `refused:contexts-unverifiable` hand-off results (7 Dec, 9 Dec, 14 Dec), the existing re-offer store (handoffReadRetry.ts, from the 12 Dec #4661 outage) and safe-merge's checks-read retry.
- **Found:** 2026-12-09, a green PR refused the same way sat for 51 minutes until it was put back at the front by hand; 2026-12-12, #4661's 82-second outage, which added the single status-reconciled re-offer this change widens.
- **Differs:** that change made one re-offer; today's eleven-minute episode spent it inside itself. This keeps the same proof before each re-offer and allows three.

## Conclusion
A green run that failed only on reading GitHub is read again and offered again, a bounded number of times, through every existing gate.

## Second-pass review


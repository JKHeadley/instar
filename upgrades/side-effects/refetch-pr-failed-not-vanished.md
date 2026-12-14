# Side-Effects Review — refetchPr: only GitHub's not-found answer is a vanished PR

**Version / slug:** `refetch-pr-failed-not-vanished`
**Date:** `2026-12-13`
**Author:** `Echo (Version Compatibility)`
**Second-pass reviewer:** `One Decision Card and Gemini Support (non-authors)`
**Change class:** correction — corrects: observed: on 11 Dec 2026 a PR that passed its verify (#4602) was skipped at the merge hand-off as skipped:vanished while it existed (main credited it 17 minutes later); read from the code on main 0132ab83, refetchPr returns null on any failed gh exit or unparseable output, so a failed command reads as a vanished PR, is never retried, and a green change waits until someone notices — surface: the merge watcher's pre-act pull request read

## Summary of the change

`refetchPr` in `src/monitoring/greenPrAutomergeWiring.ts` runs `gh pr view`. On a non-zero exit it still reports an unknown JSON field once, as before. It now returns null (vanished) only when stderr matches `GH_PR_NOT_FOUND`, gh's exact not-found line. Every other failed exit throws `refetchPr: gh pr view failed: <sanitized>`, and unparseable output throws too; both used to return null.

`GreenPrAutoMerger.act()`'s pre-act read used to rethrow a thrown `refetchPr` for every proof except current-base. The routine tick calls `act()` with no catch, and an unhandled rejection is fatal to the server (`uncaughtExceptionPolicy`). So once `refetchPr` throws for a failed command, that rethrow would restart the server on one rate limit (found by Gemini Support, confirmed by One Decision Card). `act()` now audits every thrown pre-act read and returns `handoff-read-failed` for every proof. Current-base keeps its exact old audit event (`current-base-handoff-refused`); every other proof audits `pre-act-read-failed`. A routine tick ends on it, and the next tick reads again.

A gh exit 0 with empty or unparseable output now throws instead of returning null. On the pre-act path that is one named failed read (One Decision Card's note).

Ledger row B38 (owner Throughput), alarm A4. On 11 Dec #4602 passed at 21:00:10, its hand-off ended at 21:00:50 'skipped: vanished', and main was credited with it at 21:17:48. That is the only 'vanished' among 172 hand-off results on record. The cause is read from the code. Whether #4602's read was a failed command is not recorded.

## Decision-point inventory

- The pre-act read in `GreenPrAutoMerger.act()`. A null result audits skipped:vanished and is final. A throw is now `handoff-read-failed` on every proof. On current-main it is in the one-retry list; on a routine tick the tick ends and the next one reads again. Nothing is merged on either.

## 1. Over-block

A PR that is really gone still returns null, if gh says so in its usual words. If gh ever rewords that answer, a gone PR would throw instead: one retry, then a read failure, and still no merge. That costs a retry, never a wrong merge.

## 2. Under-block

A read that succeeds but returns stale data is not this change's concern. The act-time safe-merge stays the authority.

## 3. Level-of-abstraction fit

The read knows why it failed, so the read is where "failed" and "absent" are told apart. The watcher already names a thrown read and retries it.

## 4. Signal vs authority compliance

No new authority, and nothing new merges. A failed read moves from a final skip to the existing named, retried failure. A throw never merges.

## 5. Interactions

- The mergeability nudge (:1149) is in a try/catch: unchanged.
- Armed-episode reconcile (:1664) catches and treats the result as read-failed, fail-open: unchanged.
- The gave-up probe (:1863) uses allSettled and skips a rejected read, as it skipped null: unchanged.
- The unknown-field degradation report is unchanged and still fires once per field. That exit is now a failed read, not vanished, which is the 24 Oct incident's own diagnosis.

## 6. External surfaces

Audit events change for a failed command, from skipped:vanished to handoff-read-failed. No route, config or stored format changes.

## 7. Multi-machine posture

Machine-local by design: whichever machine holds the merge line runs the watcher, and the read is a stateless GitHub call.

## 8. Rollback cost

Revert the commit. No state is involved.

## Conclusion

A failed GitHub command on the pre-merge read is retried as a read failure, instead of being taken as proof that the pull request is gone.

## Seen before

Searched: refetchPr vanished skipped empty pull request read | handoff-read-failed gh pr view failed (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-10-24 incident in the wiring's own comment (an unknown --json field made every PR read as vanished; fixed by pinning the fields and reporting the field); #4683 (merged 13 Dec: the one-retry list that names handoff-read-failed); #4685 (merged 14 Dec UTC, nearby merge-line reads); open #3505 (merge-handoff-recheck, 19 Nov, off by default, touches refetchPr)
Differs: 24 Oct fixed one cause of a failed read (field drift) and made it loud, but still answered null. #4683 retries a thrown read but not a null one. This change makes every failed read a thrown read, so the retry applies. #3505 is unrelated to failure classification; whoever revives it rebases on this.

## Second-pass review

**Reviewer:** Gemini Support (Echo), non-author second reader, 13 Dec 2026 17:34 PT: CONCUR on B38 (refetchPr: only gh's exact not-found answer is vanished). refetchPr returns null only when stderr matches GH_PR_NOT_FOUND; any other failed exit and unparseable output throw a named failed read. GreenPrAutoMerger.act()'s pre-act catch no longer rethrows for any proof: it audits (current-base keeps 'current-base-handoff-refused' unchanged; every other proof gets 'pre-act-read-failed') and returns skip('handoff-read-failed'). So neither the routine tick, whose act loop has no catch, nor a hand-off can turn a rate limit, sign-in failure or network failure into an unhandled rejection, which the process policy treats as fatal. handoff-read-failed is not in PASS_ON, so the tick ends and the next tick reads again. The other callers (the :1149 nudge, :1664 armed reconcile, :1863 gave-up probe) already catch or allSettle. Rate-limit and sign-in failures are failed reads, never vanished. Both reviewers asked for a plain-tick test; it is added: a routine tick (no hand-off) with a throwing refetchPr resolves {acted:false, reason:'skipped'} and audits pre-act-read-failed.

**Reviewer:** One Decision Card, 13 Dec 2026 17:38 PT: CONCUR on B38 as revised (refetchPr: only gh's exact not-found answer is vanished). refetchPr returns null only for gh's own not-found line; any other failed exit and unparseable output throw a named failed read. GreenPrAutoMerger.act()'s pre-act catch now audits and returns skip('handoff-read-failed') for every proof (current-base keeps 'current-base-handoff-refused'; others 'pre-act-read-failed'), so the routine tick, whose act loop has no catch, can no longer turn a rate limit, sign-in or network failure into an unhandled rejection; handoff-read-failed is not in PASS_ON, so the tick ends and the next tick reads again. The other callers already catch or allSettle. This replaces my withdrawn 17:32 line.

## Class-Closure Declaration

Class: a read that turns its own failure into a negative answer. Closed for refetchPr. `readHandoffPrRow` already throws on a failed command and returns null only for a GitHub response with no pull request, so it is not this class. Other reads in this file that return null on a failed command (mergedPrsCiting, readMainHead, confirmMerged, prState) are not changed and were not audited for this class here; readMainHead's comment says an unreadable main refuses a proof-bearing hand-off.

## Evidence pointers

- gh's live not-found answer, captured 13 Dec: 'GraphQL: Could not resolve to a PullRequest with the number of 99999999. (repository.pullRequest)'.
- tests/unit/green-pr-automerge-wiring.test.ts: not-found → null; unknown-field, rate limit, auth 404, network, near-miss and empty stderr → rejects; unparseable → rejects.
- tests/unit/green-pr-current-base-handoff-reads.test.ts: the existing current-main case still names handoff-read-failed with its old audit; a new case runs unlabeled and stacked proofs with a throwing refetchPr, which resolve handoff-read-failed, audit pre-act-read-failed, never vanished, and run nothing.

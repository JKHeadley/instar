# Side-Effects Review — a promise closed in error by a session can be reopened, with the closure kept on record

**Change class:** correction — corrects: observed: on 12 Dec an agent cleaning up about 290 stale promises found some closed as done in error, and the reopen route refused every one with not-review-closed because it undoes only closures the promise review made — surface: the commitment reopen route and tracker now reopen a deliver or withdraw too, keeping the undone closure on the row
**Version / slug:** `commitment-reopen-own-close`
**Date:** `2026-12-12`
**Author:** `Echo Bugs`
**Second-pass reviewer:** Echo Gemini Support (non-author), CONCUR d01ed291 03:14 PT on 2ba922ca; Chief rulings (a) and (b) built after it, PIN path removed after the (b) delta read; final (b) diff CONCUR on f9a1d47d 03:20 PT

## Summary of the change

Harm prevented: a promise marked delivered or withdrawn by mistake could not be put back. `POST /commitments/:id/reopen` refused with `not-review-closed` unless the promise review had made the close. The only way out was a new promise, which splits the history over two ids and leaves the wrong close standing as "delivered". On 12 Dec a stale-promise cleanup closed about 290 rows in batches, and some rows closed as done turned out to be unproven; none could be reopened.

`src/monitoring/CommitmentTracker.ts` (`reopenFromReview`): the precondition is now "the row is delivered or withdrawn" instead of "the promise review closed it". Before the row goes back to pending, the closure being undone (status, when, its resolution text, and closedBy when the review made it) is appended to a new `priorClosures` list on the row with the reopen time and reason, capped at the last 20. Three refusals: `not-closed` for a row that is not delivered or withdrawn (replaces `not-review-closed`), and `reopen-superseded` for a row a work card superseded (`supersededBy` not written by the review), because the graveyard reconciler would re-close it and the card owns that work; and `reopen-behavioral-withdrawn` for a withdrawn behavioral rule unless the review withdrew it (Chief ruling (b), below). Unchanged: the reason is required (4+ characters), the 30-day window, the refusal for minted conversation ids, own rows only, the audit line in the promise-review log, the beacon re-arm, and the review's closure caps (`reviewClosures` is kept through a reopen).

`src/server/routes.ts`: the 409 for a withdrawn rule carries a plain detail (if the person wants the rule back, record it as a new commitment from their own message). The 200 answer lists `deadlinePassed` (any of nextUpdateDueAt, softDeadlineAt, hardDeadlineAt already past) with a `redate` line naming the PATCH, because a reopen keeps the old times and a past one makes the row overdue at once (Chief ruling (a)). `src/data/awareness/commitment-reopen-own-close.md`: a feature note so agents reopen instead of opening a duplicate, and check their person's words before reopening something the person withdrew.

## Rulings on the read (Chief, 12 Dec 03:15 PT)

- (a) A reopen keeps old deadlines, so a row reopened past its deadline is overdue at once and the person can be told it is late again: accepted with the guard that the feature note and the 200 answer say to re-date in the same step. No refusal.
- (b) A reopened behavioral row writes its rule back into every session's injected rules. Not accepted for rows the operator withdrew (named harm: a rule the owner withdrew returns to every session on an agent's word). The row cannot tell an operator's withdraw from a session's (only the review sets `closedBy`, and the withdraw route passes only id and reason), and no proof an agent cannot produce reaches this route, so a withdrawn behavioral row is not reopenable here unless the review withdrew it. A delivered behavioral row and a review-withdrawn one stay reopenable. A first build took operator origin from a valid dashboard PIN; the delta read (Gemini Support 03:18) showed agents hold that PIN, so the audit would record an agent's act as the operator's. The Chief ruled (03:18) to drop the PIN path; a real operator-origin reopen, if wanted, is a separate car on the verified-approval surface.

## Decision-point inventory

- Changed: which closed rows the reopen route accepts (any deliver or withdraw, not only review closures). Invariant rule, no new judgment.
- Added: refusal of a card-superseded row, and of a withdrawn behavioral rule (unless the review withdrew it).
- Unchanged: who may call it (bearer, own rows), the window, the reason requirement.

## 1. Over-block
None added. A card-superseded row was already refused (not-review-closed) and stays refused under a clearer name.

## 2. Under-block
A session can now reopen an ordinary promise the operator withdrew (not a behavioral rule: ruling (b)). The tracker does not record who made a deliver or withdraw, so the route cannot tell them apart. The cost is a promise back in pending with the reopen reason on it; the operator's withdrawal stays in `priorClosures` and one withdraw closes it again. The feature note tells agents to check the person's words first. The removed test asserted the old rule; it is replaced by one that shows both closures kept.

## 3. Level-of-abstraction fit
In the tracker method the route already calls; no new route.

## 4. Signal vs authority compliance
The caller's reason is the authority for a reopen, as before; the row keeps the evidence of every close it undid.

## 4b. Judgment-point check
No new judgment point.

## 5. Interactions
PromiseBeacon re-arms on the existing resumed event. The graveyard reconciler cannot re-close a reopened row: a review-set supersededBy is still cleared, and a card-set one is refused before any change. The review caps still count review closures through a reopen.

## 6. External surfaces
The refusal code `not-review-closed` becomes `not-closed` (409 as before). No dashboard or script in the repository matches on it. New optional field `priorClosures` on commitment rows.

## 7. Multi-machine posture
Unchanged: reopen stays own-rows-only (a replica row's closure is its owner's to undo). `priorClosures` travels with the row through the existing commitment replication like any other field.

## 8. Rollback cost
Revert the commit. Rows reopened meanwhile stay pending with an extra field that older code ignores.

## Migration parity
No config, hook or template change. The feature note is an awareness entry, rebuilt for existing agents on update.

## Seen before

Searched: reopen commitment closed by deliver or withdraw refused | promise closed in error cannot be undone (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-12-12 ruling log (a read of open promises to the owner, many not delivered or unclear); 2026-11-30 memory lesson (a commitment transition changes owner only and is not a close); 2026-12-11 ruling log (jobs closed with their owner list kept); 2026-07-04 memory note (a live proof unrelated to promises)
Differs: none of these changed what a reopen accepts. The 12 Dec ruling that a row whose evidence says unproven is not closed as done is the need: those rows must go back to open without losing their history.

## Conclusion
Small rule change in one method, with the undone closure kept on the row and tests for both kinds of close, the superseded refusal and a second reopen.

## Second-pass review (if required)

**Reviewer:** Echo Gemini Support, who did not write this change, 12 Dec 2026 03:14 PT, read tree 2ba922ca on ce8ef4f9 (d01ed291): CONCUR, no hold. Only caller is the reopen route through PromiseReview.reopen (reason of 4+ characters, audited); own rows only; open rows refused not-closed and card-superseded rows reopen-superseded; nothing lost, the undone closure goes to priorClosures. It raised two consequences of the named trade-off for the Chief: (a) old deadlines make a late reopen overdue at once, (b) a reopened behavioral row re-injects its rule. The Chief ruled both (section above) and both are built in this tree. Delta read of (b) on 766ecc9b (Gemini Support 03:18): the refusal right, but a dashboard PIN is no operator proof; the PIN path is removed per the Chief's 03:18 ruling. Final (b) diff confirmed by Echo Gemini Support (non-author) on tree f9a1d47d, 12 Dec 2026 03:20 PT: CONCUR, harm closed (no pin or operatorOrigin in the patch, old signatures restored, the refusal returns before any mutation and is audited as refused, delivered and review-withdrawn rules still reopen).

## Evidence pointers
- tests/unit/PromiseReview.test.ts (describe "reopen": a session's deliver and withdraw reopened with priorClosures; a review close then a session close reopened twice with both on record; card-superseded refused; a pending row refused as not-closed; a withdrawn behavioral rule refused with nothing changed and the refusal audited; a delivered and a review-withdrawn behavioral row reopened)

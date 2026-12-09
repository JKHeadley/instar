# Side-Effects Review — Orders tightening: sent record from other machines, repeated event ids, refused sends, remote capture wait, Slack keys

**Version / slug:** `orders-tightening-cmt2872`
**Date:** `2026-12-09`
**Author:** `echo (Orders Come Back owner)`
**Second-pass reviewer:** `independent reviewer subagent (see the sections below)`
**Change class:** `Change class: correction — corrects: CMT-2872 — surface: an overdue order reminder that the router refused keeps trying instead of going quiet after three passes, a repeated action on an order is refused instead of silently lost, and a dated hand-off to another machine no longer pauses the send`

## Summary of the change

Tier 1: small and reversible (a revert restores the old behaviour; no migration). 12 files, about 455 lines added and 95 removed, most of it tests. One review round plus two re-checks (the first re-check found two blocking errors in the self-action model, both fixed).

- `src/orders/SentLedger.ts`: new `validSentRow`; `absorb` validates every peer row (key grammar `n|p|d|cos7|cosd:`, own-property state, whole attempts within the cap, readable time inside the 30-day window and at most one day ahead, optional `failures` and `holdUntil` checked), takes the higher attempt count between two pending rows, keeps the higher refusal count and this machine's own wait, writes each taken row to disk, and reads at most 80,000 rows. New `recordFailure`: a refused send gives its attempt back and holds the key 5 minutes, doubling, at most 6 hours; the 16th refusal (`SENT_MAX_REFUSALS`) stamps `gave-up`. `shouldSend` honours the wait. `beginAttempt` carries the refusal count.
- `src/orders/FollowThroughPass.ts`: the `send` dependency may answer `refused: true`; notices, issuer digests and the Chief of Staff copy call `recordFailure` on a refusal. `readPeerLedgers` returns `unknown[]`.
- `src/orders/orderWiring.ts`: the peer ledger reader passes rows through untyped; `absorb` validates them.
- `src/orders/OrderService.ts`: a caller `eventId` starting `adopt:` is refused (400 `order-event-id-reserved`). A caller id already in the order's history is a retry only when kind, caller, `to`, `reason`, `evidence` and (for a confirm) the order's `expectedResult` and `kind` all match; the retry answers with the order as it stands, even when closed. Any other reuse is 409 `order-event-id-taken`. After the write (local or forwarded), an event stored under the caller id that differs from this call's is also 409 (two simultaneous calls).
- `src/orders/OrderStore.ts`: `appendEvents` takes `opts.patchOnlyWithNewEvents`; order actions pass it, so when the action's event was already present its patch (confirm details) is skipped too. Adoption marks and the pass's creation-notice stamp keep the old behaviour.
- `src/orders/orderModel.ts`: `ORDER_CONV_KEY_RE` accepts Slack keys of `[A-Za-z0-9_.:-]` only.
- `src/server/routes.ts`: the order pass `send` returns `refused: true` for a router "not delivered" answer and for missing messaging, never for a thrown send. `orderCaptureFromSend` is now synchronous up to the decision and returns `{ waitForAnswer, record }`; `POST /messages/send` waits (bounded at 1.5 s) only when the recipient was found on this machine.
- `src/testing/selfActionRegistry.ts`: the `order-follow-through-pass` model now has both brakes and the waits; bound 18 sends per key (2 possibly-delivered + 16 refused), ticked at the 6-hour longest wait so the horizon cannot hide a send.

## Decision-point inventory

- Peer sent-row acceptance (`SentLedger.absorb`): tightened; malformed rows are dropped (they only ever suppressed or allowed a notice).
- Order action acceptance with a caller event id (`OrderService.act`): tightened; a clashing id now gets 409 where it used to get a false 200.
- Retry policy of the order pass for refused sends: changed from "three tries then give up" to "wait and retry, give up after sixteen refusals".
- Send route answer timing: no longer waits for a remote recipient's order record.

## 1. Over-block

A legitimate peer row always has a key this ledger wrote, a known state and attempts within the cap; rows older than 30 days were already dropped on load. A peer whose clock runs more than a day ahead has its rows dropped: at worst one notice repeats, bounded by the attempt cap. A caller that reused one event id for two different actions now gets 409 instead of a false success; that call was already being thrown away, so nothing that used to work stops working. A caller that sends ids starting `adopt:` is refused; no shipped caller does (the dashboard and skills send no event id of that shape). Slack keys: every place in `src` that builds a `slack:` key uses only the accepted characters (the reviewer checked each builder), so no real key is refused.

## 2. Under-block

A refused send to a session on the same machine is not reported as refused by `MessageRouter.send` (it sets `delivered` only for cross-machine sends), so the pass still reads it as delivered and stamps the key sent. This was there before this change and is tracked as its own Orders task (CMT-160 on the M5 machine, proposal due 2026-12-10). <!-- tracked: CMT-160 --> Validation checks shape, not truth: an authenticated peer can still send a well-formed `sent` row and suppress one notice, as before. A peer that sends only well-formed rows can still delay a key by at most its own attempt count.

## 3. Level-of-abstraction fit

Row validation and the retry brake live in `SentLedger`, the single owner of sent state; the pass only reports whether a send was refused. The event id rule sits in `OrderService.act`, the single entry for order actions. The wait decision sits in the capture function, which already knew whether the recipient was local.

## 4. Signal vs authority compliance

No new authority. The ledger's brakes limit the pass's own sends (self-restraint, not a judgment on others' actions). The 409 is input validation on an enumerable invariant (one id names one event).

## 4b. Judgment-point check (Judgment Within Floors standard)

No static heuristic at a competing-signals decision point.

## 5. Interactions

- The existing three-attempt brake is unchanged for sends that may have been delivered; the reviewer confirmed the existing give-up test still holds because its failing send carries no `refused`.
- A peer row never weakens a local row (`sent` stays `sent`), and taking a peer row never shortens this machine's wait.
- Only the lease holder absorbs, so a peer cannot undo a returned attempt.
- `markSent` writes a clean row, clearing the refusal count and wait.
- The background order record keeps its own rejection handler; the waited-on promise has one too, so no unhandled rejection.
- The issuer's morning list and the Chief of Staff copy still list an order whose reminder gave up, so giving up never hides an overdue order.

## 6. External surfaces

`POST /orders/:id/<action>` can now answer 409 `order-event-id-taken` or 400 `order-event-id-reserved`. `POST /messages/send` to a session on another machine answers without `orderRecorded` and without the pause (the order is still recorded). No message text a person sees changes.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable.

## 6c. Delight the user (Delight the User standard)

No screen a person sees — not applicable.

## 7. Multi-machine posture (Cross-Machine Coherence)

The sent record is machine-local by design and merged by the lease holder through the existing peer reader (`/follow-through/sent?scope=local`); this change makes that merge validated and durable. Rows with the new optional `failures` and `holdUntil` fields are ignored as extra fields by a machine on the previous version, which keeps its old behaviour. Order events replicate as before; the event id rule runs where the action is taken.

## 8. Rollback cost

Revert the commit. Ledger rows written with `failures`/`holdUntil` are read by the old code as ordinary pending rows (it ignores the extra fields), so no repair is needed.

## Self-action convergence

The `order-follow-through-pass` controller fires sends on its own, so this change modifies a self-triggered controller. Control-loop edge: a pass tick sends a notice for each due key. Steady-state bound: per key, at most 18 sends in total: a third possibly-delivered failure always ends the key, so the most is 2 possibly-delivered plus 16 refused (or 3 plus 15). Refused sends are spaced 5, 10, 20 … minutes apart, at most 6 hours. Settling brake: `gave-up` after 3 possibly-delivered attempts or 16 refusals (about 58 hours of refusals). All counters and the wait are durable in the ledger file. Ratchet: `tests/unit/self-action-convergence.test.ts` drives the updated model (`src/testing/selfActionRegistry.ts`, `order-follow-through-pass`, boundK 18, tickMs 6 hours, so 20 and 40 ticks both give 18).

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable (this is source code, not a prompt, hook, config, skill or standards text). The self-action case is covered above: `defectClass: unbounded-self-action`, `closure: guard`, `guardEvidence: {enforcementType: ratchet, citation: tests/unit/self-action-convergence.test.ts + src/testing/selfActionRegistry.ts#order-follow-through-pass, howCaught: the ratchet drives the modeled controller under sustained refusal and fails if sends exceed boundK 18 per key or keep growing with the horizon, so dropping the refusal brake or the wait would be refused}`.

## Evidence pointers

- `tests/unit/orders-pass.test.ts`: a refused overdue notice still pending with no attempts used after six passes, held inside its wait, sent once the router recovers; the 5-minute to 6-hour wait and its reload; the sixteen-refusal give-up; absorb refusing twelve kinds of bad row (including a prototype name as state), taking two good ones and keeping them after reload; absorb never weakening a sent row and not copying a peer wait.
- `tests/unit/orders-store-service.test.ts` also: an order action whose event is already present does not apply its patch, while adoption-style writes and empty-event stamps still do.
- `tests/unit/orders-store-service.test.ts`: a repeated event id refused for a different time, caller, kind and the creation event's id; a retried deliver answering after the order closed; two simultaneous calls with one id; the reserved `adopt:` prefix.
- `tests/unit/orders-model.test.ts`: the Slack key pattern.
- `tests/integration/orders-routes.test.ts` (unchanged): the same-machine dated hand-off still answers with `orderRecorded`.
- Test runs: not run on the M5 (reserved for the shared test line); the tree goes to Studio Turns for the Mini run with these four files.

## Harm pass (non-author)

**Reviewer:** independent reviewer subagent (Claude), read-only, on the uncommitted diff.
**Verdict: concur** (blocking 0, non-blocking 6). Non-blocking: (1) the state check used `in`, so `'constructor'` passed; (2) a confirm retry did not compare the confirm's details; (3) the absorb cap could cut later peers; (4) two simultaneous calls with one id could still lose one; (5) a taken peer row reset the local refusal count; (6) a refused creation notice would retry every 6 hours forever. Pre-existing: (7) same-machine refusals read as delivered. Checked and fine: every existing Orders test by reading, the moved closed-order check, the `adopt:` id shape, lease-holder-only absorb, rejection handlers, and every Slack key builder.

**Author response:** (1) `Object.hasOwn`, test row added. (2) a confirm retry must match the order's `expectedResult` and `kind`. (3) cap raised to 80,000, the reader's 16 x 5,000. (4) after a local append, a differing stored event under the caller id answers 409; test added. (5) absorb keeps the higher refusal count and the local wait. (6) new settling brake: `gave-up` after 16 refusals, test added, self-action model updated to both brakes (its first bound of 7 was wrong; see re-check 1, now 18). (7) tracked separately as CMT-160. <!-- tracked: CMT-160 -->

## Second-pass review

**Reviewer:** independent reviewer subagent (Claude), re-check 1 of the author response.
**Re-check 1: concern** (blocking 2, non-blocking 2). Blocking: the new model called `f.clock.now()`, which does not exist (`nowMs()`), so every ratchet test for this controller would throw; and the bound of 7 was a horizon effect, since an 8th send lands at tick 33, failing the 2x-horizon and per-target tests (the true per-key limit is 18). Non-blocking: a losing simultaneous confirm still wrote its details through the patch; the forwarded path had no post-write check. Checked and fine: the model follows `beginAttempt`, `recordFailure` and `shouldSend`; `Object.hasOwn`; the 80,000 cap; the refusal count merge; the sixteen-refusal brake and its tests; the confirm retry check; the local post-write check and the race test.

**Author response 2:** `nowMs()`; bound 18 (`SENT_MAX_ATTEMPTS - 1 + SENT_MAX_REFUSALS`) with the tick at the 6-hour longest wait and the outcome mix two possibly-delivered then refused; `patchOnlyWithNewEvents` for order actions only (adoption marks keep their patch, because a re-adoption by the same machine reuses its deterministic id); the post-write check runs on the forwarded result too.


**Re-check 2: concur** (blocking 0, non-blocking 2). Confirmed the model gives 18 sends on ticks 0 to 17 at both 20 and 40 ticks and passes every ratchet test by reading (settle, 2x horizon, per target, restarts, governor), the patch skip applies only to order actions, and an honest forward survives the holder's validation unchanged field by field. Non-blocking: (1) redacting after the length cap could push a long reason past the cap, so the holder would store a different text and an honest forwarded action would get 409; (2) a same-caller confirm losing a race still answered 200 without its details.

**Author response 3:** (1) the text is cleaned again after redaction. (2) the post-write check also compares the order's `expectedResult` and `kind` for a confirm. Both are one-line changes inside the reviewed functions.

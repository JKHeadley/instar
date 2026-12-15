# Side-Effects Review — a Codex refusal before typing is reported to the sender as refused

**Version / slug:** `codex-refusal-reported-as-refused`
**Date:** `2026-12-14`
**Author:** `echo (Small Failures builder)`
**Second-pass reviewer:** `Increasing Throughput (non-author)`

**Change class:** correction — corrects: observed: a message refused by a Codex session before anything was typed (rollout baseline unavailable, delivery journal unavailable, confined pane, shutdown) reached its sender as "outcome unknown: tmux did not confirm the injection; the message may have arrived", so the sender could not tell a certain refusal from a possible arrival (Chief of Staff class list of 5 Dec, item h) — surface: `src/messaging/MessageDelivery.ts` failure report for a refused send

## Summary of the change

SessionManager.rawInject returns false both when it refuses before touching the pane and when a send fails part-way. MessageDelivery could not tell them apart, so it reported every false as "outcome unknown ... the message may have arrived". rawInject now records a read-once flag, refusedBeforeTyping, at each refusal that returns before any pane effect and leaves nothing the drain could still deliver: a confined pane, shutdown, no journal key, the rollout baseline unavailable before a row exists, the baseline bind failing after a row exists only when that row is confirmed closed (dispatch-failed), and the journal's own typed backpressure refusal (InboundDeliveryBackpressureError, thrown after a transaction that wrote no row). Any other journal error keeps the outcome unknown, because prepare commits its row and then reads it back, so a throw may follow a committed row the drain can still deliver. Each new attempt clears the flag first, as consumeQueuedNotTyped (CMT-2795) does. The tmux operations keep their own per-send flag: each sendKeys first drops any old flag (its own and SessionManager's), then sets it for its own confined-pane refusals and, on the Codex path, takes SessionManager's flag for this send; a physical failure never sets it. MessageDelivery reads it only when sendKeys returned false: if set, the result is phase failed, shouldRetry false, reason "refused before typing: the receiving session refused the message and nothing was typed", with no outcomeUnknown. Otherwise the result is unchanged.

tests/helpers/codexFollowupFixture.ts now passes the required projectName ('codex-followup-fixture') to SessionManager, so the narrow type check exits clean; SessionManager reads it only when it launches a session, which no fixture test does.

**Framework scope (per-framework):** the delivery layer's confined-pane refusal is framework-general: for every framework it returns before typing and is reported as refused. The refusals inside SessionManager.rawInject (shutdown, the delivery journal, the rollout baseline) reach the delivery report only on the Codex CLI path (codex-cli), the one path where the delivery layer sends through rawInject; other frameworks, Claude Code included, type through tmux directly, so a failed send there keeps the existing outcome-unknown report.

## Decision-point inventory

None added. Whether to type, refuse, queue or retry is unchanged; only the failure report changes.

## 1. Over-block

None: no send is refused that was sent before.

## 2. Under-block

A refusal that is certain but cannot be proven so here still reads as unknown: any journal error other than its typed backpressure refusal, and a baseline bind failure whose closing transition was not confirmed. A flag left in SessionManager by another caller (a Telegram inject, which does not read it) is dropped at the start of the next delivery send, so it never reaches a different send's report.

## 3. Level-of-abstraction fit

The flag lives where the refusal is decided, beside queuedNotTyped; the delivery layer only reads it.

## 4. Signal vs authority compliance

A report only; no gate.

## 4b. Judgment-point check (Judgment Within Floors standard)

No LLM judgment.

## 5. Interactions

shouldRetry stays false, so MessageRouter's retry behaviour is unchanged; outcomeUnknown is no longer set for this case, so a reader that treats outcomeUnknown as "may have arrived" now sees a plain failure. Searched src and every test tier for "outcome unknown", "may have arrived" and outcomeUnknown: the existing MessageDelivery tests use tmux stubs without the new read and keep the old wording.

The delivery layer's confined-write guard stays the FIRST statement of sendKeys in messageDeliveryTmuxOps.ts (v5). Group 63's full run on 14 Dec failed tests/unit/confined-send-keys-chokepoints.test.ts because v4 put the per-send flag clearing before the guard. In v5 the guard comes first, its refusal branch records this send's flag itself, and the clearing runs after it. The chokepoint test's pattern now also accepts exactly that guard body, `{ refusedBeforeTyping.add(tmuxSession); return false; }`, and requires the one line between the signature and the guard to be a comment, so no statement can run before the guard.

## 6. External surfaces

The message record's failureReason and the sender's send result.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface.

## 7. Multi-machine posture (Cross-Machine Coherence)

Per process; each machine gets it on update.

## 8. Rollback cost

Revert the commit.

## Migration parity

None needed: server code only.

## Unverified, stated plainly

Not run against a live Codex session; the SessionManager cases use the real manager with the Codex fixture's terminal stand-in.

## Seen before

- **Searched:** the delivery-result records.
- **Found:** 2026-12-05, CMT-2795 made a queued message read "queued, not typed" instead of "injected", with the same read-once flag.
- **Differs:** that fixed the success wording; this fixes the refusal wording.

## Conclusion

A sender can now tell a certain refusal from a possible arrival.

## Second-pass review

**Reviewer:** Increasing Throughput (non-author), 14 Dec 2026: CONCUR on v5, static, as on v1 to v4. The confined-write guard runs first, flags only this refusal and returns false; the next unconfined send clears both stale flags; the pinned test requires a comment before the guard and accepts only the two exact refusal forms; the new case checks both sends. Identity (non-author) read the chokepoint test change: CONCUR, static.

# Side-Effects Review — a permanent repair failure clears any acknowledgement in force

**Version / slug:** `permanent-failure-clears-ack`
**Date:** `2026-12-12`
**Author:** `Gap Fixes Go Live (echo)`
**Second-pass reviewer:** see the Second-pass review section

**Change class:** correction — corrects: observed: a permanent repair failure set within 24 hours of an acknowledgement left the ack in force, so the peer could try once more and the dashboard hid the stopped card — surface: Line Steward breaker store (lineState setSkewBreaker)

## Summary of the change

This is the residual Small Failures named in its review of the tell-after car (4c4125a0, 11 Dec 23:41 PT). The Chief confirmed it as the right first job (537f506d, 12 Dec 00:21 PT).

- `src/localVerify/lineSteward/lineState.ts` `setSkewBreaker`: when the breaker being set is `permanent-failure`, the open row's `ack` and the machine-level ack are deleted. PeerSteward reads `breaker && !acked` from the row's ack, so the stop now holds at once. The dashboard's stopped card shows when no ack is in force, so it now shows at once too. A fresh `ack()` (the "Restart repair" tap) still clears the breaker, as before.
- `tests/unit/line-steward-lead.test.ts`: one test covers this. It writes an ack, records four failed repairs ending at the daily rung, then checks that the breaker is set, both acks are gone, `budget.acked` is false, and a fresh ack still clears the breaker.

## Seen before

Searched: permanent failure clears acknowledgement | test machine permanent failure ack left set | line steward ack not cleared after permanent failure (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-12-11 ruling the Chief ruling log (the repair button GATES (Line Steward breaker trip -> PeerSteward refuses until a person …); 2026-07-17 memory front-line-mentee-rollout-pattern.md (Standing pattern — prove risky/not-yet-fully-live behaviors on the mentee (Codey) first, …); 2026-12-12 ruling the Chief ruling log ((journal applier, from installed dist): the Studio PULLS; one apply per peer per kind per…); 2026-06-09 memory project_across_time_pipeline_enabled.md (The across-time learning pipeline (correctionLearning + correction-analyzer + failure-ana…)
Differs: the 11 Dec ruling is the rule this change enforces (a breaker trip gates repair until a person acknowledges it); it did not cover an ack written before the permanent failure, which is the gap closed here. The other three hits are unrelated (mentee rollout, journal applier pulls, the learning pipeline). No earlier fix of this gap was found.

## Decision-point inventory

- permanent-failure: still blocks until a person acknowledges it; now an earlier ack cannot soften it.

## 1. Over-block

It blocks one daily attempt that could previously run inside a stale ack. That attempt was a retry of a repair already judged unable to succeed, so nothing legitimate is lost.

## 2. Under-block

No issue identified. Flapping and lead-unstable trips are untouched.

## 3. Level of abstraction

The store method that sets the breaker, so every caller that sets permanent-failure gets the same behaviour.

## 4. Signal vs authority

permanent-failure is the one remaining authority, and its condition is a real finding (two identical failures at the daily rung). This makes that authority consistent rather than adding a new one.

## 5. Interactions

`setAck` deletes the row's breaker; this change deletes the acks when the breaker is set. The two compose: the newest action wins. The lead's `activeAck` returns null after this, so the out-of-line reminders for that machine resume, which is the right behaviour for a stopped repair.

## 6. External surfaces

The dashboard's stopped card appears at once in this case instead of up to 24 h later. No text changes.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Yes. The page and card are unchanged; in this one case the existing stopped card with its "Restart repair" button now appears when it should.
2. **Zero raw internals as primary content?** Yes. Nothing new is shown.
3. **Destructive actions de-emphasized?** There is no destructive action.
4. **Plain language + phone width?** Unchanged wording and layout.

## 6c. Delight the user (Delight the User standard)

No page, text or layout changes. The only visible effect is that an existing card appears on time instead of hiding behind a stale acknowledgement. No screenshots, because no rendered surface changed.

## 7. Multi-machine posture

Machine-local by design, as before: the lead holds the skew row and acks, and peers read the lead's row.

## 8. Rollback cost

One revert. No data migration.

## Second-pass review

**Reviewer:** Small Failures (non-author, read only), CONCUR 00:24 PT Sat 12 Dec 2026 (e023eacb) on staged tree 278d2d35. It does what it says: the peer blocks on its next read and the stopped card shows; a fresh ack() still restarts repair. There is no repair loop (the stop is stronger than before), no person is misled (reminders resume, which is right for a stopped repair), and nothing is lost.

Latent, recorded rather than fixed (no reachable path): the flapping and lead-unstable trips skip only a row already carrying their own breaker. So a permanent-failure row that also passed one of those counts could be overwritten to flapping and then auto-acked. The reviewer could not reach that count while the row stays open, because closed episodes do not pile up while a machine is out of line. The one-line guard (skip both trips when row.breaker is permanent-failure) belongs in LineSteward.ts. That file is being changed by the tell-after car still in flight, so the guard is left to avoid a conflict on a path that cannot be reached today.

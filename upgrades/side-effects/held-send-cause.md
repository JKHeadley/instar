# Side-Effects Review — quick-clearing Telegram capacity holds retry in about 2 s, and every capacity hold logs its cause

**Version / slug:** `held-send-cause`

**Change class:** correction — corrects: observed: on 12 Dec 2026 `GET /never-silent/incidents` sendHolds showed 14 Telegram sends held as `credential-capacity-unavailable`, each 40-60 s (one 222 s at 03:00, one 120 s at 09:00), all delivered, including the Chief of Staff's messages to the owner at 10:45 (55 s) and 10:50 (43 s); the server log named no cause — surface: the send-site handling of a local capacity refusal in TelegramOriginService, the runtime's short retry, and the store's review-schedule row

## Summary of the change

- `OriginEgressCapacity.ts`: `ORIGIN_CAPACITY_CLEARS_SOON` = grant-expired, consume-refused, rate-window-full, owner-not-ready. These are the causes that clear within about a second: the 250 ms permit ran out (an event-loop stall between reserve and send), its consume was refused, the 1.25 s window was full, or the owner is in its first window. Also `originCapacityRefusalCause(error)`, which returns the refusing evaluation's cause, or `unexplained` when an authority could not say.
- `TelegramOriginService.ts`, at the send site: every non-lease local refusal writes one line with the operation id, the cause and the retry pace (no token, chat or text). A quick-clearing cause gets the 2 s step (`nextOriginLeaseLapse`), and `#hold` passes `retrySoon` to the runtime. Every other cause, including `unexplained`, keeps `nextOriginLocalRefusal` (30 s).
- `TelegramOriginRuntime.ts`: `onHold` arms the existing short-retry episode (`armLeaseLapseRetry`, the same per-lifetime wake budget) when `retrySoon` is set.
- `OriginStoreBackend.ts`: the review-schedule row move made for a lease refusal now applies to every local refusal. Only an earlier-dated row moves, so a 30 s capacity refusal leaves a 30 s row as it was.

The durable reason stays `credential-capacity-unavailable`, so the store, the incidents record and the owner-DM retried-hold list are unchanged. The live notice path is unchanged.

Harm prevented: an owner-facing reply arriving about a minute late for a refusal that cleared in a second, with no record of why.

## Decision points
- **Which causes are quick:** only causes whose own mechanism clears in at most about 1.25 s. owner-closed, account-unknown, owner-check-failed and unexplained keep 30 s, because a fast retry would only be refused again.
- **The retry budget is not new:** the armed episode is the lease retry's, under its existing per-lifetime wake cap. Only one episode runs at a time, so a second refusal during a running episode falls to the regular recovery pass.
- **No resend logic changes:** the recovery pass sends the held operation as before. A local refusal still does not charge the transport budget.

## Fit
The same treatment the lease refusals already get (lease-freshness-lapse-retry), extended to capacity causes with the same character. The log line follows the lease line's format and rules.

## Self-action

unbounded-self-action: closed. The only added action is arming an existing retry episode. It is bounded by that episode's four steps and its per-lifetime wake budget, and each step only runs the existing recovery pass.

## Signal vs authority
No change in authority: a capacity refusal still holds the send. Only the retry time and a log line change.

## Multi-machine posture
Per process. The capacity owner, the store and the hold reasons are unchanged.

## Rollback cost
Revert the commit. There is no state, schema or config change.

## Seen before

Searched: credential-capacity-unavailable held send retry | lease-freshness-lapse-retry | nextOriginLocalRefusal 30 s (the day's never-silent incidents, Token Pacing's report 33f8e0eb, the lease-freshness change)
Found: lease-freshness-lapse-retry (named the two lease reasons, logged them, and gave them the 2 s step and the armed retry); the 2026-11-14 note in TelegramAdapter that capacity holds on Echo landed late
Differs: that change left every non-lease capacity cause at 30 s and unlogged. This change gives the quick-clearing ones the same short retry and logs every cause.

## Round 2 (screen 769 RED, 11:20)

Three unit tests failed: two in adapter-authored-format and one in recovered-history-format. Each held a send on `rate-window-full`, then ran `recoverHeld()` itself and expected that pass to send. With this change the armed short retry sent the reply first, at about 2 s. The store at failure shows the operation `accepted` with a second attempt `accepted`, so the reply was delivered, not lost. The tests' own passes then found nothing left to send.

These tests use a capacity refusal only as a way to hold a send; the cause itself is not what they test. Their fixture now uses `account-unknown`, which keeps the 30 s step and arms nothing, so they run exactly as before. The same fixture swap is made in late-capacity (unit), telegram-origin-routes (integration) and telegram-held-retry-format-lifecycle (e2e), which hold on the same fixture and then wait, recover or restart. The quick-cause test in lease-freshness-lapse now also restores the window and checks that the armed retry itself sends the reply once and reports it delivered.

## Second-pass review

**Reviewer:** Version Compatibility (echo-version-compatibility), an independent session that wrote none of this change, 12 Dec 2026 11:00 PT: CONCUR on exact tree cf051fab, a static read of the four source files: "Quick causes ... get nextOriginLeaseLapse (2 s, capped by the deadline). 'unexplained' and every other cause keep the 30 s nextOriginLocalRefusal. retrySoon is passed only when an attempt was actually scheduled. ... The schedule row move widened to all local refusals: it moves only a later-dated row to the new attempt time ... only the quick causes actually move earlier. Durable reason, schema and notice path are unchanged."

Its nit, not taken, with the reason: "the store step for a quick cause is a flat 2 s per refusal, with no growth ... retries every 2 s until the deadline and writes one warn line each time." The 2 s step only makes the send eligible again. What re-runs it is either the armed episode, which runs one at a time with four steps under the per-lifetime wake budget (a refusal during a running episode does not start another), or the regular recovery pass at its own cadence. So repeated refusals produce at most one attempt and one line per wake or pass, not one every 2 s. That bounded growth is already there; a second schedule would add a mechanism with no named harm.

Round 2, Version Compatibility, 12 Dec 2026 11:31 PT: CONCUR on tree c7d9e7c9 (tests only): "src is byte-identical to cf051fab ... account-unknown is a real cause ... not in ORIGIN_CAPACITY_CLEARS_SOON, so those formatting, audit and restart tests take the 30 s step with nothing armed and run as they did before the cause change. The lease-freshness-lapse quick-cause test now proves the new behaviour end to end ... the right proof of 'sends once, not twice'. The other tests naming rate-window-full ... do not drive the origin runtime's held path, so the armed retry cannot race them. No nits."

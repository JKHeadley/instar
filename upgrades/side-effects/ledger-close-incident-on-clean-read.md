# Side-Effects Review — a login incident closes on a clean read of an account signed in by another route

**Version / slug:** `ledger-close-incident-on-clean-read`
**Date:** `2026-12-13`
**Author:** `Echo (Token Pacing)`
**Second-pass reviewer:** `independent non-author read (see below)`

## Summary of the change

Tier 1 (a revert fully undoes it). One source file (`src/core/SubscriptionLoginLedger.ts`, one condition widened, plus a comment) and three new unit cases in `tests/unit/subscription-login-ledger.test.ts`.

**Change class:** correction — corrects: observed: Mini login incident 42 (13 Dec 2026) — surface: a login incident never closed after the account was signed in again by any route other than the quota poller

`recordObservation` closed an open incident only on the outcome `transition-to-active`. The poller emits that only when it is itself the one that moves an account from needs-reauth to active. A sign-in by follow-me submit-code (or by hand) sets the pool status active directly, so every later poll emits `resolved-clean` (QuotaPoller emits it only when the status is not needs-reauth) and the incident stayed open indefinitely. Now `resolved-clean` closes an open incident the same way, through the existing `recordStatusInTransaction(..., 'active', ...)`, which is a no-op when no incident is open.

## Decision-point inventory

- `SubscriptionLoginLedger.recordObservation`, clean-read branch: one more outcome (`resolved-clean`) reaches the existing close path. No new outcome kind, no change in QuotaPoller, routes, config, defaults or lists.

## 1. Over-block

None: this only closes bookkeeping incidents; it blocks nothing.

## 2. Under-block

`resolved-clean` has one emitter (QuotaPoller, where a reading came back and the pool status is not needs-reauth). Every path that opens an incident first marks the account needs-reauth, so in normal operation the incident now closes only after some other writer has already set the account active, which is the case being fixed. It is NOT always proof of sign-in: for Codex, `resolved-clean` also follows a `codex-rollout` snapshot (a local file), which `transition-to-active` and the relogin runtime's authenticated-use check both reject as proof. So a Codex incident can close on a non-proof read if (a) the needs-reauth pool write was swallowed while the incident opened, or (b) a writer set the account active without proving the sign-in. Both are rare. The next refused live read opens a fresh incident, so it corrects itself; the cost meanwhile is the lost slow-retry link of the closed incident. Accepted as small under the one-round rule; a later change can exclude `codex-rollout` before closing if it is ever seen.

## 3. Level-of-abstraction fit

Right layer: the ledger owns incident lifecycle; the poller already reports the clean read. Fixing it in each sign-in route would leave any future route with the same gap.

## 4. Signal vs authority compliance

Bookkeeping only. The incident's closure feeds the relogin service's `sourceIncidentOpen` (an open repair for a closed incident stops being re-admitted), which is the intended effect once the account is verified signed in.

## 4b. Judgment-point check

No competing signals: a successful authenticated read is the recovery fact.

## 5. Interactions

- `reopenCancelledIncident` is unchanged; it never reopens a `resolved` incident, and it already refuses to reopen when a clean read exists after a cancellation.
- `SubscriptionReloginRuntime`: a suggested or approval-held repair row whose source incident is now closed is closed by the existing `closeResolvedElsewhere` path, as it was on the Mini (row 4ad28d27 closed itself at 14:50:30 while incident 42 stayed open).
- Login-history route and dashboard read the incident as resolved, with a `relogin-resolved` event, `corroboration: status-preexisting`.

## 6. External surfaces

None new. The login-history route shows fewer stale open incidents.

## 7. Multi-machine posture

Machine-local ledger; each machine closes its own incidents from its own polls.

## 8. Rollback cost

Revert the one condition. Incidents closed in the meantime stay closed (correctly: their accounts read clean).

## Seen before

Searched: resolved-clean | transition-to-active | relogin-resolved | incident never closes (src, tests, side-effects records, 2026-12-13)
Found: Mac Mini incident 42 (sagemind-justin, exchange-failed, opened 13:11 PT 13 Dec) stayed open after the follow-me sign-in was validated at 14:50:24 PT and through poller cycles to at least 15:08 PT; evidence in Token Pacing's evidence-mini-relogin-incident42-20261213.txt.
Differs: no earlier record of this gap; the reopen-cancelled-incident work (relogin-reopen-cancelled-incident.test.ts) covered the opposite direction.

## Test and awareness inventory (Chief's standing rule)

- Carried: every existing case in tests/unit/subscription-login-ledger.test.ts (normalize, open/dedupe/close via recordStatus, restart persistence, watermark, absence windows, escalation, mixed coverage, admission cap, supersedeCause block) and tests/unit/relogin-reopen-cancelled-incident.test.ts unchanged.
- Added: clean read closes an open incident (with one relogin-resolved event); clean read with no incident is a no-op; absence read leaves an incident open and transition-to-active still closes it.
- Owed: none. Awareness: no agent-facing capability changed, so no awareness entry.

## Conclusion

Small bookkeeping correction; safe to screen in a group (no shared default or list edited).

## Second-pass review

Independent non-author read-only subagent, 13 Dec 15:42 PT. It found the ledger code, interactions (reopenCancelledIncident, scanCandidates, blockers, sourceIncidentOpen, closeResolvedElsewhere) and the three new tests sound against the real APIs. No existing test is at risk: the only existing resolved-clean calls run with no open or an already-cancelled incident, and the device-limit, relogin-runtime and pool-route tests use no poller sink, a mocked ledger, or recordStatus directly. One CONCERN: §2 wrongly said resolved-clean always rests on an authenticated read (the Codex codex-rollout case). Fixed by rewording §2 above, which now names the edge and its self-correction. The reviewer also noted transition-to-active has two more emitters (device-limit release, rate-limit clear), so the Summary sentence is narrower than the code; no behavioural effect.

## Evidence pointers

- Mini server log 13 Dec: 21:11:28Z and 21:26:28Z needs-reauth (exchange-failed); 22:50:24Z follow-me completion validated; incident 42 closedAt null at 23:08Z.
- Screen list for Turns: the twelve test files that use SubscriptionLoginLedger (listed in the handoff).

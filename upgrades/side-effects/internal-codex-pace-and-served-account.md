# Side-Effects Review — internal Codex calls leave an account on pace to wall, and record who served them

**Version / slug:** `internal-codex-pace-and-served-account`
**Date:** `2026-12-07`
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** `independent subagent (see Second-pass review)`

## Summary of the change

1. `src/core/SubscriptionPool.ts`: `pickInternalCallAccount` keeps its order (eligible accounts, most room, then soonest weekly reset first), but now passes over an account that `weeklyPaceWouldWall` says will reach 95% of its weekly allowance before its reset, at its average pace so far this week, while another eligible account is not on that pace. If every eligible account is on pace, the pick is exactly what it was. The new exported `weeklyPaceWouldWall` answers false for no reading, a passed reset, or less than 10% of the week elapsed, so an unknown never moves a call.
2. `src/core/internalCodexAccount.ts`: a per-hour, per-account tally (calls, failures, average latency) fed by the Codex provider's existing `onCallObserved` hook, which no caller passed until now. Finished hours go to a sink.
3. `src/core/intelligenceProviderFactory.ts`: forwards `onCallObserved` to the Codex provider (it already forwarded `resolveAccount`).
4. `src/commands/server.ts`: both internal Codex provider builds pass `onCallObserved: recordInternalCodexCall`; the sink appends one JSONL row per account per finished hour to `logs/internal-codex-account-calls.jsonl` under the state dir, flushed at exit.
5. `src/data/state-coherence-registry.json`: registers that log as `audit-internal-codex-account-calls`, machine-local, append-only, class A with the standard 32 MB / 4-segment bound.

Why (CMT-2876, the 2026-12-07 gate-timeout report): on 7 Dec at 09:53 PST, Codex Dawn SageMind was at 70% weekly and rising about 2 points an hour, with its wall projected around 00:36 that night and its reset on Wed 23:33. It holds four sessions the line cannot lose. Every internal Codex call from the Studio server (about 515 an hour, 9.9M input tokens) went to it, because its weekly reset was the soonest by seconds. Adriana was at 41% and Amrch at 45%, with resets minutes later. `/metrics/features` records calls per component, not per serving account, so the share could only be inferred from the picker's rule. On the live readings at 09:55: Dawn SageMind projects ~110% (skipped), Adriana ~65% and Amrch ~71% (eligible), so internal calls move to Adriana until it is on pace itself, then to Amrch.

## Decision-point inventory

One decision changes: which pool account an internal Codex (or Claude) call runs under, in `pickInternalCallAccount`. The reset-first rule (dcc90cfbb4; for Claude too at the operator's ask, topic 144201) exists so that weekly room that would expire unused is spent first. The change keeps that rule and adds one exception: an account whose room would NOT expire, because it is on pace to run out before its reset. The same picker serves internal Claude calls in `internalCallLogin.ts` when choosing among several Claude accounts, so they get the same exception; its single-named-account check (`pickInternalCallAccount([named], ...)`) is unaffected, because with one candidate the fallback keeps it. Sessions, swaps, placement and `eligibleSiblingAccounts` are untouched.

## 1. Over-block

No call is refused; the change only chooses among accounts already eligible. The worst case is a call that lands on an account with a later reset while the soonest-reset account still had room it would have lost. That happens only when that account projects at least 95% by its reset, and then the "lost" room is at most about 5% of a week.

## 2. Under-block

Pace is the average since the week began, not the recent rate. An account that was quiet early and is now spent fast is caught late, as on 7 Dec. That is still strictly earlier than today, which never moves a call until the account is walled. An account that projects under 95% but then has a heavy burst can still wall; the reactive sibling tail is unchanged and still covers that.

## 3. Level-of-abstraction fit

The pace check sits beside `accountRoom` in `SubscriptionPool.ts`, the module that owns per-account room readings, and uses the same `lastQuota.sevenDay` reading. The tally sits in `internalCodexAccount.ts`, the module that already owns the internal account choice and `lastInternalCodexAccountId`. No new route; the log is read with ordinary file tools.

## 4. Signal vs authority compliance

The pace check uses the same quota reading the picker already trusts, and only reorders. The tally is a gauge: it never feeds a decision, and a throwing sink is swallowed (tested).

## 5. Interactions

- `eligibleSiblingAccounts` reads `lastInternalCodexAccountId()`, which still names the account actually picked, so the failure tail still excludes the right one.
- `projectMomentumRuntime` uses `accountRoom`, which is unchanged.
- The provider calls `onCallObserved` only when an account was named (never for ambient calls), inside try/catch, after the call has finished. No added latency on the call path beyond a map update.
- Coverage: calls on the ambient login (no account named, or `codexAccountSelection.enabled: false`) are not tallied, because the provider observes only named accounts. A finished hour is written when the next call arrives or at exit, so on a quiet machine a row can lag.
- Log growth: about (accounts x 24) rows a day, ~15 KB a day for five accounts, under the registered class A bound.
- Existing tests: the room/reset tests use accounts that are not on pace (for example 70% with an hour to reset projects ~70%), so their expectations hold.

## 6. Rollback

Revert the commit. `intelligence.codexAccountSelection.enabled: false` is NOT a rollback for the pace check: it returns internal calls to the ambient login, which on the Studio is the same Dawn SageMind account. No data migration; the log can be deleted.

## Second-pass review

**Reviewer:** independent general-purpose subagent (Claude Opus 5.5), one round, 2026-12-07, read-only (no tests run), concurred with nits.

Its findings:
- The pace math is correct at every edge: passed reset, NaN, no reading, a reset more than 7 days out, early week, and the exact 95% boundary.
- Every existing picker test still passes on its trace. It computed each fixture's projection in the unit, integration and e2e tests.
- `internalCallLogin.ts`: the single-named-account check is unaffected; multi-account Claude picks change as described.
- Wiring is real. The observer runs in the provider's `finally`, the factory forwards it, and the server passes it at both builds. Calls made before the sink is set stay in memory and are flushed later.
- The circular import is safe: `WEEKLY_WINDOW_MS` is read only inside the function. The registry annotation matches the lint pattern.

Nits, all taken:
- The main new test would have passed without the change, because Adriana's reset was earlier than Dawn SageMind's. It now uses resets minutes apart, as in the incident, plus a control showing Dawn SageMind is still picked when not on pace.
- The wording "run out before its reset" overclaimed. It now says "projected to reach 95% by its reset", and the docstring says an account already at 95% or more is always flagged.
- The notes now say the tally covers only calls on a pool account, and that an hour is written lazily.
- The projected figure is now ~110% everywhere.

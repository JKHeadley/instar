# Side-Effects Review — an internal Codex call that hits a usage limit moves to another Codex account, once

**Version / slug:** `codex-usage-limit-failover`
**Date:** `2026-12-08`
**Author:** `Echo (Small Failures, CMT-2876)`
**Second-pass reviewer:** Project Momentum, CONCUR (c1ab794c)

## Summary of the change

- `src/core/CodexCliIntelligenceProvider.ts`: `onCallObserved` samples carry `usageLimited`; `onModel` carries `accountId`; a usage-limit failure on a resolver-chosen account retries once on a different resolver-chosen account when 5 s or more of the deadline remain. The retry is subscription-only with file credentials on both transports. Any other end of a pooled usage limit throws the existing neutral `AccountUsageLimitedError`; a held-pool `NoEligibleLoginError` passes through instead of degrading to ambient.
- `src/core/internalCodexAccount.ts`: a usage-limit sample holds the account out of internal picks for 15 minutes (in memory). The account source is handed `isHeld`. When only holds empty the pick, the resolver throws `NoEligibleLoginError('all-cooling-down')` rather than returning ambient.
- `src/commands/server.ts`: the internal pick and the router's sibling resolver skip held accounts.
- `src/core/types.ts`, `src/core/intelligenceProviderFactory.ts`: type widening only.
- `src/core/CircuitBreakingIntelligenceProvider.ts`, `src/monitoring/FeatureMetricsLedger.ts`: the metrics row carries `accountId`, stored in a new nullable `account_id` column. If the column add is refused, the insert keeps the prior shape so the ledger still opens.

## Decision-point inventory

- **Whether to retry:** new. Exact conditions: usage-limit wording, a resolver-chosen account, no caller override, not aborted, at least 5 s left, and a different account named on re-resolve.
- **Which account internal calls use:** changed only by excluding held accounts. All pool accounts held ⇒ a neutral refusal, not ambient.
- **How a pooled usage limit reaches the breaker:** as the existing neutral `AccountUsageLimitedError` (error row, slot released, breaker unchanged), never as a generic rate limit.

## 1. Over-block

An account is held for 15 minutes even if its limit resets sooner. Cost: internal calls use another account for that time; if every pool account is held, internal Codex calls are refused (a shed row, the caller's fallback runs) until a hold ends, instead of running on the ambient login, which would most likely be one of the same walled logins.

## 2. Under-block

- Two pool rows holding the same login (a twin slot) are held by id, so the twin can still be picked once; the retry then fails on the twin, which is held in turn. Bounded at one extra failed call.
- Holds are in memory: a restart forgets them, costing at most one failed call per walled account.

## 3. Level-of-abstraction fit

The retry lives in the provider, where the account is chosen, so it covers gating and non-gating callers alike. The hold lives beside the existing per-account tally that already receives `onCallObserved`.

## 4. Signal vs authority compliance

The usage-limit match only moves a call to another account of the same framework. It never blocks, never changes stored pool state, and never answers a gate.

## 4b. Judgment-point check

No LLM judgment. The match is on Codex's own usage-limit wording.

## 5. Interactions

- **Circuit breaker:** a retry that succeeds means the breaker never sees the usage-limit error. Every other end of a pooled usage limit (no time, no other account, the retry also walled) and a held-pool refusal reach it as the existing neutral errors, so one walled account, or a walled pool, never opens the shared breaker. A usage limit on the ambient login (selection off) reaches it as before.
- **Credentials on the retry:** the retry is not a `requiredRoute` call, so its account is marked `subscriptionOnly`: file credentials and the subscription-only child env on both transports. A configured proxy base URL or API-key escape hatch cannot carry it, so the row's account is the account that answered.
- **Router sibling tail:** unchanged; it now also skips held accounts, so it does not offer the account that just walled. The neutral `AccountUsageLimitedError` text does not match the router's rate-limit test, so a deferrable call goes to its swap rather than its rate-limit backoff, which is the right move for one account's wall.
- **Deadline:** the retry runs with the remaining time, so a call never exceeds its original timeout by more than spawn overhead.
- **Feature metrics:** one new nullable column; existing reads are unchanged. A refused column add keeps the prior insert shape (tested).

## 6. External surfaces

No route, no config key. One new column in `feature_metrics`.

## 6b–6c. Operator surface and delight

No screen changes.

- Screenshots: no visible change.

## 7. Multi-machine posture

**Machine-local by design.** Each machine holds and retries its own internal calls.

## Second-pass review

Round 1 (independent reviewer) found three real harms, all fixed in this revision: (1) a held or walled pool could still open the shared breaker; (2) the retry could run through a proxy or key route instead of the selected account; (3) a refused `account_id` column add would stop the metrics ledger from opening. Re-check: Project Momentum (a peer session, not the author's subagent), CONCUR, message c1ab794c, harm-only, on revision 88806a87. The only later change is one source-text assert line in `tests/unit/internal-codex-account-room.test.ts`, updated to match the changed source. M5 screen GREEN on this tree.

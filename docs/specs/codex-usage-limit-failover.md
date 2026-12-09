---
title: "An internal Codex call that hits a usage limit moves to another Codex account, once"
date: 2026-12-08
author: echo (Small Failures, Big Delays; CMT-2876 fixes 1 and 2)
review-convergence: none yet (drafted 2026-12-08; one review round at admission)
approved: false
eli16-overview: codex-usage-limit-failover.eli16.md
parent-principle: Structure beats Willpower
---

# An internal Codex call that hits a usage limit moves to another Codex account, once

## The problem

Review-gate calls on Codex (CoherenceReviewer, UnjustifiedStopGate, CompletionClaimVerify, CorrectionMeaningGrouping) miss their 30-second deadline often (CMT-2876). One cause: the account the internal-call picker chose answers "You've hit your usage limit" while the pool's quota reading for it still shows room, because that reading is minutes old.

- `pickInternalCallAccount` (`src/core/SubscriptionPool.ts`) keeps choosing that account until the next reading, so every internal call fails on it.
- The provider (`src/core/CodexCliIntelligenceProvider.ts`, `evaluate`) never moves the call. The router's sibling-account step (`src/core/IntelligenceRouter.ts`) runs only for gating or deferrable calls with a failure-swap tail, so UnjustifiedStopGate, which is not gating, gets no second try.
- The failed call reaches `CircuitBreakingIntelligenceProvider`, which reads "usage limit" as a rate limit and opens the shared breaker. One walled account then sheds every LLM call on that breaker.
- The per-feature metrics row records the component, framework, model and error class, but not which account served the call, so "which account were the failed gate calls on" cannot be read per component.

## The change

1. **The provider reports a usage-limit failure.** `onCallObserved` samples gain `usageLimited: true` when the error text matches Codex's usage-limit wording (`/usage[ _-]?limit/i`). A 429 or a timeout does not match.
2. **The account is held out of internal picks.** `recordInternalCodexCall` (`src/core/internalCodexAccount.ts`) holds a usage-limited account for 15 minutes, in memory. The server's pick source and the router's sibling resolver both skip a held account. The pool's stored status is never changed; the next quota reading governs once the hold ends.
3. **The call retries once on another account.** When the failed account was chosen by the resolver (not named by the caller), the provider re-resolves. If that names a different account and at least 5 seconds of the call's deadline remain, it runs the call once more on that account, with the remaining time as its timeout. It never retries onto the ambient login (it may be the same login) and never more than once.
4. **The retry runs on the selected account only.** The retry is not a `requiredRoute` call, so the provider marks its account `subscriptionOnly`. Both transports (plain and exec-json) then pass `cli_auth_credentials_store="file"` and build the subscription-only child env, exactly as for `requiredRoute`: no proxy base URL and no API-key escape hatch can carry the retry, so the metric's account is the account that answered.
5. **A pooled wall never opens the shared breaker.** Once a resolver-chosen account has answered "usage limit", every outcome other than a successful retry throws the existing neutral `AccountUsageLimitedError` (`src/core/internalCallLogin.ts`): too little time left, no other account, the same account named again, or the retry's account also at its limit. `CircuitBreakingIntelligenceProvider` already records that error as an error row and releases its slot without opening the breaker.
6. **Held-pool exhaustion is not ambient.** `resolveInternalCodexAccount` throws the existing neutral `NoEligibleLoginError('all-cooling-down')` when the pick is empty only because of holds (the same source, ignoring holds, would pick an account). The provider passes that error through instead of running on the ambient login, and the breaker records a shed row and stays closed. With selection switched off (no source), or a source that picks nothing for its own reasons, the call runs ambient as before.
7. **The metrics row names the serving account.** The provider's `onModel` report carries `accountId`; the breaker funnel passes it into the feature-metrics row; `FeatureMetricsLedger` stores it in a new nullable `account_id` column, added to existing databases at open. If that column add is refused, the ledger keeps the prior insert shape (without `account_id`) so it still opens and records. The failure kind is the existing `error_class` (a usage limit on the ambient login reads as `rate-limit`, a deadline miss as `timeout`).

## What it does not do

- It does not change which account is picked when no usage limit has been seen.
- It does not change gate deadlines, the router's failure-swap tail or the breaker's rules; it uses the breaker's existing neutral dispositions.
- It does not write to the subscription pool.

## Rollback

`intelligence.codexAccountSelection.enabled: false` already turns internal account selection off; with no named account there is no hold and no retry. Reverting the change removes the column write; the column itself stays and is harmless.

# Side-Effects Review — a cancelled model call is labelled timeout, not parse

**Version / slug:** `origin-recovery-timeout-class`
**Date:** `2026-12-10`
**Author:** `Echo`
**Second-pass reviewer:** Echo Gap Fixes Go Live (non-author), CONCUR b1b87c5f

## Summary of the change

The Telegram origin-recovery diagnosis runs under a 30 s cap (`within(..., 30_000, controller)` in `TelegramOriginService.requestDiagnosis`). When the cap fires it aborts the controller, the abort reaches the provider through `options.signal`, and `spawnCodexExecJson` (`src/providers/adapters/openai-codex/transport/codexSpawn.ts`) rejects with `Error('Codex exec-json aborted')`. `classifyLlmError` (`src/core/llmErrorClass.ts`) matches `\bJSON\b` case-insensitively against "exec-json", so the feature-metrics row in `CircuitBreakingIntelligenceProvider.evaluate` was recorded with `errorClass: 'parse'`. 7 of the 8 "parse" rows on the Studio in four days were 30009-30814 ms with no output.

Fix: in the one place the error class is computed with the caller's signal in scope (`CircuitBreakingIntelligenceProvider.evaluate`, main error branch), a failure while `options.signal.aborted === true` records `'timeout'`; otherwise `classifyLlmError(err)` as before. This matches the classifier's existing rule that an `AbortError` is a timeout.

## Decision-point inventory

None changed. `errorClass` on the metrics row is a label only. The thrown error is unchanged, so PromptGate (which classifies the error it receives itself to pick its 1-minute or 5-minute backoff cap) and the breaker see exactly what they saw before.

## 1. Over-block

No blocking. Nothing new is refused or held.

## 2. Under-block

Not applicable. A genuine provider failure that happens to land after the caller aborted is labelled timeout; the caller had already given up on the call, so timeout is the truer label.

## 3. Level-of-abstraction fit

Right layer: the circuit-breaking funnel is the single writer of llm metric rows and the only place where both the error and the caller's signal are in scope. A per-caller patch or a per-provider message change would leave other aborting callers mislabelled.

## 4. Signal vs authority compliance

Signal only. It changes a stored label, never a decision.

## 4b. Judgment-point check

No judgment. A deterministic fact (the signal was aborted) picks the label.

## 5. Interactions

- LlmQueue preemption also aborts through the same signal; those rows now read timeout instead of whatever the provider message matched (often parse or other). That is consistent with the existing AbortError rule.
- The `NoEligibleLoginError` / `AccountUsageLimitedError` branch is unchanged.
- Rate-limit handling reads the message, not the label, and is unchanged.

## 6. External surfaces

None. No routes, config or messages. Rate reviews built on `feature_metrics.error_class` see timeout for these rows.

## 7. Multi-machine posture

Machine-local metrics; nothing shared.

## 8. Rollback cost

Revert the commit; no state or migration. Old rows keep their old labels.

## Conclusion

Smallest change that makes the label true. Ship.

## Second-pass review

**Reviewer:** Echo Gap Fixes Go Live (non-author) — CONCUR, no named harm (message b1b87c5f, 10 Dec 2026 21:19 PT). Change sits only in the metric row errorClass; thrown error, breaker, PromptGate backoff and the 30 s cap untouched; no src consumer turns this label into an action.

## Evidence pointers

- `tests/unit/CircuitBreaking-feature-metrics-tap.test.ts`: "a failure after the caller aborted its signal records timeout, not parse" and "a genuine parse failure with a signal that was not aborted still records parse".

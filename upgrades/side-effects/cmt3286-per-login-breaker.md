# Side-Effects Review — circuit breaker per login for internal LLM calls (CMT-3286)

**Version / slug:** `cmt3286-per-login-breaker`
**Date:** `2026-12-11`
**Author:** `Gap Fixes Go Live (echo)`, author helper
**Second-pass reviewer:** see the Second-pass review section

**Change class:** correction — corrects: one Codex login's rate limit opening the breaker for every internal Codex call — surface: internal LLM call breaker and internal account pick

## Summary of the change

CMT-3286 second half, item (b). Item (a), walling the account on its first usage-limit error, is already on main (c013db3543, #4456, CMT-2876) and is not touched.

- `src/core/LlmCircuitBreaker.ts`: each breaker gets one child breaker per login with the same settings (`forLogin`, `peekLogin`); `configure` and `reset` reach the children. Adds an in-memory list of logins whose breaker is open (account ids only), readable with `isLoginCircuitOpen`.
- `src/core/CircuitBreakingIntelligenceProvider.ts`: a call that names a login checks that login's breaker first; when it is open, the call is shed and the framework slot is handed back. A rate limit from a known login opens only that login. A rate limit with no known login opens the framework breaker, as before. A success or an ordinary error closes the reported login, and the named login too when they differ. A rate limit on a different reported login releases the named login's probe. A stand-in breaker without per-login support keeps the old behaviour.
- `src/commands/server.ts`: logins whose breaker is open sit out the internal Codex pick and the sibling list.

Harm removed: one busy login stopping every background Codex call.

## Decision-point inventory

- Whether an internal call is shed: now per login when the login is known.
- Which login the internal pick chooses: open logins are skipped.

## 1. Over-block

Less than before: other logins keep serving.

## 2. Under-block

A true provider-wide limit now takes up to one failed call per login before every login is open. When every login is open, the pick falls to the ambient login, and its error opens the framework breaker as before.

## 3. Level of abstraction

Inside the existing breaker and its one wrapper; no new subsystem.

## 4. Signal vs authority

Same authority as today (the breaker sheds calls); only its key is narrower.

## 5. Interactions

The account wall from #4456 and the room check in SubscriptionPool still apply first. The open-login list is shared by account id across breakers in the process; the last write wins.

## 6. External surfaces

None. Internal background calls only. No config, account, session swap or proactiveSwap code is touched.

## 7. Multi-machine posture

Machine-local by design: breaker state is in-memory per process, like the existing per-framework breaker; each machine judges its own calls.

## 8. Rollback cost

Revert the commit and ship a patch. Nothing is stored.

## Second-pass review

**Reviewer:** Token Pacing (echo-token-pacing), the named non-author reader for the CMT-3286 account fixes, read only (CONCUR 00:32 PT Fri 11 Dec 2026, tree 652404e9). The author's four doubts only cost wasted or slower internal calls during a full Codex wall and touch no money, data, credential or person. Its one note, not a hold: when the provider reports a different login than the named one, the named login's probe was never released, so that login stayed shed until restart. Closed as it suggested: the named login is closed on success and on ordinary errors, and its probe is released on a rate limit, with two test cases (tree 7acf9451). Nothing was run.

Re-line after Turns run-525 RED (01:18 PT): tests/unit/internal-codex-account-room.test.ts:226 pins the exact server.ts internal-pick line; its expected text now includes '&& !isLoginCircuitOpen(a.id)'. Car restacked on main e94cc787 (patch identical but for hunk offsets in CircuitBreakingIntelligenceProvider.ts). Token Pacing CONCUR on tree 2b135359 (01:22 PT), covering the test line, the restack and the note fix with its two cases: closing the named login when another login served is only a guess that it is healthy, and costs at most one more failed call.

Tests a screen should run: tests/unit/internal-codex-account-room.test.ts, tests/unit/llm-circuit-breaker-per-login.test.ts, tests/unit/llm-circuit-breaker*.test.ts, tests/unit/LlmCircuitBreaker*.test.ts, tests/unit/circuit-breaking*.test.ts, tests/unit/core/codex-usage-limit-failover.test.ts, tests/unit/feature-metrics-account-id.test.ts, tests/unit/*IntelligenceProvider*.test.ts.

# Side-Effects Review — private prompt and message text out of logs and error reports

**Version / slug:** `prompt-text-leaks`
**Date:** `2026-11-29`
**Author:** `Echo (Instar Agent)`
**Second-pass reviewer:** `a fresh independent reviewer (no author context), read-only, on staged tree 19852f7a21: CONCERN, two blocking items, both fixed below; confirmation of the fixed tree pending. See the Second-pass review section.`

## Summary of the change

Tier 1: a narrow privacy fix that one revert undoes completely. It touches about 9 runtime files with small edits, adds one helper module and one test file, and edits 3 existing test assertions. Effort: no spec rounds and no commit attempts, because commit and test runs were not allowed in this session.

A failed `execFile`/`execFileSync` call's message is "Command failed: <whole command line>\n<stderr>". Its `cmd`/`stderr`/`stdout` fields repeat the same. Several error paths copied that text, or a provider error built from it, into `console.*` and `DegradationReporter`, which forwards to feedback. The new `src/core/safeErrorDetail.ts` produces only structured values: the `classifyLlmError` class, the exit code, the signal, the errno and a timed-out flag. It also produces one fixed tmux failure kind, read from stderr but never copied. Files touched:
- `promptRunner.ts`, `pool.ts` and `emptyPromptCanary.ts` (interactive pool): the source error messages.
- `AnthropicSubscriptionRouter.ts`: the `onDegrade` and `onRoute` reasons.
- `UnjustifiedStopGate.ts`: the `llmUnavailable` detail only.
- `IntelligenceRouter.ts`: the gating and non-gating swap reasons.
- `LlmCircuitBreaker.ts`: `lastReason`, the OPEN log and the trip event.
- `SessionManager.ts`: the inject-failure console line and report.
- `CodexCliIntelligenceProvider.ts`, plain mode only: the thrown message drops the echoed command line and keeps stderr.

## Decision-point inventory

- `LlmCircuitBreaker.onRateLimited`: pass-through. Whether and how long the breaker opens is unchanged. Only the stored or emitted reason text changes.
- `CircuitBreakingIntelligenceProvider` rate-limit detection (`classifyRateLimit(message)`): pass-through, with one input change. A pool send-failure message no longer contains the prompt. Before, a prompt that mentioned "quota", "429" or "rate limit" could make a tmux failure read as a rate limit and trip the breaker (the 2026-08-04 class). Now a send failure reads as a transport failure. Every real provider rate-limit message keeps its stderr and is unchanged.
- `classifyLlmError` labels for interactive-pool send failures: modified, label only. The label used to depend on prompt text. It is now deterministic. A tmux timeout now reads `timeout`; before, it usually read `cli-exit`. The label decides only PromptGate's 1-minute or 5-minute re-check cap.
- `UnjustifiedStopGate` fail-open: pass-through. The kind is still `llmUnavailable`, the breaker counting is unchanged, and the route still allows the stop and reports it.
- `AnthropicSubscriptionRouter` fallback: pass-through. The fallback still runs once, and the thrown error the fallback receives is unchanged.

---

## 1. Over-block

No block/allow surface. Over-block does not apply. The change drops text from diagnostics. It does not refuse anything.

---

## 2. Under-block

These paths are of the same kind and were left unchanged; each is listed in the report.
- `SessionManager` fresh-spawn fallback report (`Why: ${errMsg}`): a spawn error might carry the tmux new-session argv.
- The `unjustifiedStopGate.route` catch in `routes.ts` (`err.message`).
- The Claude and Gemini providers still put a stderr slice in their thrown errors. This is deliberate, because the rate-limit and capacity readers need it. Any other caller that logs those errors raw still logs stderr. The sinks fixed here no longer do.
- The pool canary's `console.error(canaryErr)` infrastructure-error log prints a whole error object.

A CLI that writes the prompt into its own stderr would still have that stderr inside the thrown provider error, in memory. None of the fixed sinks prints it.

---

## 3. Level-of-abstraction fit

The fix sits at two layers on purpose:
- **At the source** where the text is only a diagnostic and no caller parses it: the pool send, spawn and canary messages, and the command line in Codex plain mode.
- **At the sinks** where callers do parse the thrown error: the router, the stop gate, the swap reasons, the breaker and the inject report. There, the in-memory error stays intact, so `classifyRateLimit`, `decideGeminiCapacityPolicy` and the fallback paths keep working.

It reuses `classifyLlmError`, the existing closed-set classifier, and does not add a parallel one. `safeErrorDetail` only adds structured exit values around it. It classifies an exec failure through a stand-in that has no command line, because `classifyLlmError` strips an echoed command only up to the first newline. `classifyLlmError` itself is unchanged, so every existing label is unchanged.

---

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: this change has no block/allow surface.

The change narrows what diagnostic text is recorded. No new check decides anything. The breaker's authority (open or close) still comes from the same inputs.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. `classifyTmuxFailure` is a fixed label for diagnostics only. It never decides an action.

---

## 5. Interactions

- **Shadowing:** `classifyTripCause` used to run on the stored, truncated reason. It now runs once on the raw reason before storage, so its narration is the same or better: it now sees past 200 characters. The OPEN log uses that value.
- **Double-fire:** none. Every report still fires once on the same event.
- **Races:** none. All new code is pure and synchronous.
- **Feedback loops:** this removes one. A prompt mentioning quotas could turn a pool send failure into a breaker trip, which caused more fallbacks.
- **Consumers checked:**
  - `ResourceLedgerPoller` records `e.reason`: it is now the fixed label, and its test assertion was updated.
  - `llmCircuitAvailable` reads only the state.
  - Nothing parses `lastReason`, the router reasons or the stop-gate detail beyond prefix checks (`failure-swap:`, `nongating-failure-swap:`, `swap-attempt-timeout:`), and those are unchanged.
  - No caller reads the `.cause` of a pool `UnexpectedError`. It is now a structured object `{exitCode, signal, errno, timedOut}`.
  - The Codex exec-json path is unchanged.

---

## 6. External surfaces

- Feedback and degradation reports sent off the machine now contain less text. This is the point of the change.
- `ResourceLedger` rows written after the update carry `rate-limit: <cause>` instead of the provider text. Older rows are unchanged.
- The breaker `status().lastReason` value changes shape. It is not served by any route found.
- Operator surface: no operator-facing actions.

---

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface. Not applicable.

---

## 6c. Delight the user (Delight the User standard)

- Screenshots: no visible change. Only log and report text changes, and no screen is touched.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: each machine formats its own errors before reporting them. No durable state is added. No user-facing notices or URLs are added. No status surfaces change.

---

## 8. Rollback cost

This is a pure code change: revert it and ship a patch. No migration is needed. Rolling back brings the text back into reports.

---

## Conclusion

This closes the five reported paths plus four more of the same kind: the pool spawn credential, the canary send, the gating swap reason and the Codex plain-mode message. Three behaviours change, each deliberately and each documented above:
- A pool send failure can no longer look like a rate limit because of words in the prompt.
- The `classifyLlmError` label for a pool send failure is deterministic, and a tmux timeout now reads `timeout`.
- Breaker trip reasons are fixed labels.

Not yet verified:
- No test, build or type check has been run, because the machine is shared.
- The second-pass review has not been run.

Before the commit, the test files listed in the report must pass, and the reviewer must concur.

---

## Second-pass review (if required)

**Reviewer:** a fresh independent agent (no author context, read-only, no tests run), 2026-11-29 20:55 PT, on staged tree 19852f7a21773824ad053cd4b3b21d263ef31b9c.
**Verdict:** CONCERN, then fixed. Traced all five paths to their sinks for every provider shape and found no remaining copy of prompt, message, stderr, stdout, cmd, cause, path or credential text on them.
**Blocking findings and fixes:**
1. The Stage-B manifest check would fail pre-push: `src/core/safeErrorDetail.ts` is reached from `CodexCliIntelligenceProvider.ts` and was neither certified nor excluded. Fixed: added to `excluded` in `src/data/stageBCertifiedSet.ts` with a reason (pure failure-description helper, not part of Codex delivery). The manifest's own `--check` needs a built `dist/` and is run in the booked test turn after the build.
2. This section said the review had not run. Filled in here.
**Non-blocking findings, accepted for this change:**
- `LlmCircuitBreaker` stored reason always starts `rate-limit:` even when the fixed trip-cause text says the trip was a transport or argv problem; no consumer re-classifies it today.
- `SessionManager.injectMessage` labels any error inside its `try` (not only tmux) as a tmux failure; no consumer matches on the text.
- `TrackedPhysicalEffectDispatcher.ts:253` keeps the raw error in a result object that nothing logs today.
- Same leak pattern, not reached in production, not fixed here: `anthropic-interactive-pool/control/inputInjection.ts:101` (raw error as message and cause) and the provider text kept in `CircuitBreakingIntelligenceProvider.ts:387` rethrow. Both are tracked as commitment CMT-2527 (due Wed 2 Dec 18:00 PT), not in the release note.
**Independent read of the artifact:** done by the same reviewer; accurate apart from the two blocking items and the missing mention of `inputInjection.ts`, now stated above.

---

## Evidence pointers

- `tests/unit/prompt-text-leaks.test.ts`: the marker tests for every path and every provider shape.
- Updated assertions that asserted the leak:
  - `tests/unit/UnjustifiedStopGate.test.ts`: the detail used to contain the provider message.
  - `tests/unit/llm-circuit-breaker-observers.test.ts`: the trip reason used to equal the provider message.
  - `tests/unit/ResourceLedgerPoller.test.ts`: the durable row reason used to equal the provider message.

---

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect: the code copied subprocess text into reports. Not applicable. The guard for this class is `tests/unit/prompt-text-leaks.test.ts`.

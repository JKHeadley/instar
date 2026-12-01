<!-- bump: patch -->

## What Changed

Several failure paths copied private prompt and message text into logs and into degradation reports, which leave the machine as feedback. When a program such as tmux, claude, or codex fails, its error message repeats the whole command line. For `tmux send-keys -l` and `codex exec` that command line is the prompt or the user's message. For `tmux new-session` it includes the sign-in credential. Each path below now keeps only fixed values: an error class from `classifyLlmError`, the exit code, the signal, an errno code, and a timed-out flag. A new helper, `src/core/safeErrorDetail.ts`, builds these values. No message, stderr, stdout, command line or cause text gets through.

- **Interactive pool.** A failed prompt send (`promptRunner.ts`), a failed session spawn (`pool.ts`) and a failed canary send (`emptyPromptCanary.ts`) now say one fixed tmux reason: "session not found", "command too long", "timed out", "could not start" or "error". Exit values follow it. The raw tmux error is no longer kept as the error's `cause`.
- **AnthropicSubscriptionRouter.** The fallback report (`onDegrade`, reported as `AnthropicSubscriptionRouter`) and the routing note now carry a fixed description instead of `err.message`.
- **UnjustifiedStopGate.** When a provider call fails, `llmUnavailable` now reads "provider call failed (class …)" and no longer copies the evaluator prompt, conversation excerpts or paths. The non-JSON reply excerpt and the validation values belong to another team and are unchanged.
- **IntelligenceRouter.** The gating and non-gating failure-swap reasons now describe the first failure with fixed values instead of its message.
- **LlmCircuitBreaker.** A trip now stores, logs and passes to observers (including the ResourceLedger row) `rate-limit: <trip cause>` instead of the first 200 characters of the provider message. The open window, the retry-after hint and the half-open probe work as before.
- **SessionManager.injectMessage.** When an inject fails, the console line and the degradation report no longer contain the user's message.
- **Codex CLI provider, plain mode.** The thrown error no longer repeats the command line, so the prompt (a positional argument) is gone. Stderr is kept, because the rate-limit reader needs it.

## What to Tell Your User

When one of your agent's internal checks failed, the error report it sent for diagnosis could include parts of your conversation or the text it was checking. Those reports now say only what kind of failure happened, never what was being said. You don't need to do anything.

## Summary of New Capabilities

None. This is a privacy fix to existing error reporting.

## Evidence

The interactive pool's prompt-send failure produced 151 feedback reports whose reason carried the full `tmux send-keys -l -- <prompt>` command line. The code paths are in `promptRunner.ts` (`Failed to send prompt: ${err.message}`), in `AnthropicSubscriptionRouter.evaluate` (`reason = err.message` into `onDegrade`, which the server sends to `DegradationReporter`), in `UnjustifiedStopGate.evaluateInner` (`detail: msg`, which `routes.ts` reports), in `IntelligenceRouter.tryNonGatingSwap` and the gating swap loop (`firstErr.message` / `err.message`), in `LlmCircuitBreaker.onRateLimited` (`reason.slice(0, 200)`, logged, then passed to `onTrip`, then written to the ResourceLedger), and in the `SessionManager.rawInject` catch (`errMsg` into `console.error` and the report).

`tests/unit/prompt-text-leaks.test.ts` puts synthetic markers in the prompt or message and in stderr, stdout, the command line, the cause and a local path. It then checks that none of them appears in the error, the report or the console output. It covers every path above and every provider shape that can reach each path (Claude, Codex plain and exec-json, Gemini, pi, the interactive pool, and a non-Error throw). The pool tests run real subprocesses (fake tmux scripts) through real `execFile` and `execFileSync`. The same file also pins the behaviour that callers parse:
- the breaker still opens for the parsed window and still allows the half-open probe;
- a rate-limited Claude, Codex or Gemini error still becomes a `RateLimitError` and still trips the breaker;
- a send failure with "command too long" still narrates as the argv ceiling;
- a send failure whose prompt mentions quotas no longer reads as a rate limit.

The tests have not been run yet. The machine was shared, so running them was not allowed during authoring. Run them before merging.

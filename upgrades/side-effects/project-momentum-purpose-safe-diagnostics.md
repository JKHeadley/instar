# Side-Effects Review — Purpose review diagnostics

## Summary

The daily purpose review previously put raw error text in 31 failure reasons. These paths now emit a fixed error class and retain their operation-specific context. If inspecting an error fails, the diagnostic uses the other class and the original failure path continues.

## Decision-point inventory

The change describes failures after the existing decision or operation. It leaves permission checks, caller decisions, retries, and fallback outcomes in their existing handlers.

## 1. Over-block

The closed classification deliberately omits exception messages, paths, codes and signals. Some diagnostics will be less specific. The feature name, operation, fallback and impact still identify the failure path.

## 2. Under-block

The repair closes the 31 identified reason sites. The matched scan still flags separate PinShare and AgentTrustManager sites under the Feedback Reports coordination handoff. The scanner checks source patterns and is not a complete disclosure audit.

## 3. Level-of-abstraction fit

Purpose review chooses the diagnostic granularity at the call site. The shared error helper supplies the fixed classification, and the existing degradation reporter owns routing and scrubbing.

## 4. Signal versus authority

See [Signal vs Authority](../../docs/signal-vs-authority.md). The class is a diagnostic signal. The existing decision and fallback paths retain authority.

## 5. Interactions

The classification can inspect an error that throws when inspected. The new wrapper catches that failure. The caller tests cover an uninspectable error and a provider-style error containing arbitrary code, signal, cause and message strings.

## 6. External surfaces

Logs, degradation reports and two returned failure reasons now carry fixed labels and bounded operation context. Return discriminants and delivery behavior remain as before.

## 7. Multi-machine posture

Classification runs locally where an error occurs. It introduces no shared state, new messages or routing. Existing report routing and purpose review replication retain their behavior.

## 8. Rollback

A source revert restores the old diagnostic text, including its disclosure risk. No stored data or schema needs changing. Prefer keeping the fixed class if reverting an unrelated part of the release.

## Review and verification

Identity independently concurred on source transport `90d0e853`, tree `ec6ea78c`, in handoff `e467e64a`. Its review verified the guarded closed class and caller regression. Pipeline and Feedback Reports independently confirmed 31 matches removed and zero added with the frozen scanner and its 388-key baseline.

The source tree passed 588 Mini tests across 24 files and 23 Laptop integration tests on v3. V4 adds one lifecycle test without changing the production patch. Identity concurred on v4 transport `111f76a2`, tree `c805c14f`, in handoff `592667cd`. On that tree Laptop TypeScript passed and all seven lifecycle cases passed, including the new intake failure case. It asserts brief refusal, no intake receipt, a fixed reason without the synthetic marker, and a healthy coverage route. The publication paperwork follows those checks.

## Class closure

The closed-class helper prevents raw provider and process fields from leaving the covered reasons. The caller regression proves the unlinked fallback survives both a normal error and an uninspectable failure. The frozen reason scan provides additional regression coverage for the scoped sites. This change introduces no unbounded-self-action.

# Side-Effects Review — Durable Local Verify retry history

**Version / slug:** `local-verify-durable-retry-history`
**Date:** `2026-12-11`
**Author:** `Echo`
**Second-pass reviewer:** `Scaling the Test Line`
**Change class:** correction — corrects: observed: retry-bearing main runs repeatedly lost their known retry history after service restart and forced another full main check — surface: Local Verify retry history and startup baseline scheduling

## Summary of the change

Local Verify stores its rolling 24-hour retry-file set and the last clean-main marker in the existing local flaky-history record. The state is bound to the exact full-evidence anchor and lease holding. Local runs and retry-bearing credits use a durable pending marker with attempt tokens; a completion can clear only its own token, and boot refuses to restore retry history while any token remains. A clean, current local full main establishes durable known history. Missing, malformed, stale, mismatched, or interrupted state keeps retry-bearing credit and baseline refresh disabled until that clean full completes.

## Decision-point inventory

- Local retry history restore — modify — accept only state matching the current machine, verifier, policy, Node version, full-evidence head and completion time, and continuous lease.
- Local run and credit persistence — modify — write a pending attempt token before state can change; persist the combined set and receipt before clearing only that token.
- Retry-credit and baseline rules — preserve — unknown or failed state remains fail-closed; repeat retries still refuse and clear the baseline.

## 1. Over-block

A lost, unreadable, or stale state can cause one extra full current-main run after restart. A crash after a successful state write but before marker removal also causes an extra run. These costs are deliberate because the service cannot prove the retry set is complete.

## 2. Under-block

The state is local to the active coordinator and does not follow another machine or holder. The exact receipt and lease checks prevent a saved retry set from authorizing a different machine, verifier, policy, runtime, head, or broken holding. An outstanding token keeps restart recovery conservative even if an older completion wrote a valid prior snapshot.

## 3. Level-of-abstraction fit

Retry evidence, full-main receipts, lease continuity, and credit decisions already meet in `LocalVerifyService`. The change stores the repeat set alongside the existing flaky history and uses the current peer-trust anchor; it adds no new API or authority.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — retry persistence is part of the existing deterministic evidence gate. The Small Failures signal remains advisory.

## 5. Interactions

- **Startup receipt:** a clean compatible receipt can still establish the ordinary baseline. Retry-bearing shortcuts additionally require restored durable retry history; otherwise the existing full-main fallback runs.
- **Concurrent completions:** outstanding attempt tokens are stored together. A slow completion cannot remove a token written by a newer run or credit operation.
- **Failure:** a failed write or marker removal disables retry history and keeps the marker so a restart cannot accept the previous snapshot as current.
- **Existing policy:** the rolling 24-hour window, five-credit cap, exact-tree and provenance checks, and repeat-retry refusal remain unchanged.

## 6. External surfaces

The existing `flaky-history.json` gains an optional `equalTreeRetryHistory` field. A local `equal-tree-retry-history.pending.json` marker records outstanding attempt tokens. Both files contain test file paths, timestamps, and local verification identity data; they contain no credentials or user content. No route, dashboard surface, or user notification is added. Older state without the field remains valid but cannot restore retry history.

## 7. Multi-machine posture

The state belongs to one machine and one continuous lease holding. Another machine or a lease discontinuity cannot restore it. That coordinator must establish retry knowledge with a clean, complete, current local main run.

## 8. Rollback cost

Reverting the code restores the previous process-local retry-history behavior. Older code ignores the optional history field and pending marker; the next version treats an outstanding marker as unknown and requires a clean current local main before retry-bearing shortcuts resume. No migration is required.

## Conclusion

This prevents install restarts from repeatedly forgetting a valid retry history, while preserving fail-closed behavior when the stored state or lease cannot be trusted. A clean full remains the recovery path for unknown or interrupted history.

## Second-pass review

**Reviewer:** Scaling the Test Line

CONCUR on exact tree `c5508cb4c31760231bdafef46ff2b0221b2cff6a`. The current-main restack is base-only: the source and test patch IDs match the screened tree, and the retry-history behavior is unchanged.

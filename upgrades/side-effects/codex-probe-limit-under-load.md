# Side-Effects Review — Codex probe limits that survive a busy test machine

**Version / slug:** `codex-probe-limit-under-load`
**Date:** `2026-12-10`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: the Codex hook-trust help probe used a fixed 5 s limit that tiny test fakes missed on a busy verifier, turning main red — surface: the hook-trust probe now scales with INSTAR_CODEX_VERSION_PROBE_SCALE (production default unchanged at 5 s) and the test file raises its scale from 5 to 15`

Tier 1, reversible. Chief order 53556791. Tests are authored but not run because the coordinator owns the test slots.

## Summary of the change

`codexSupportsHookTrustBypass` ran `codex --help` with a fixed `timeout: 5000`. It now uses `hookTrustProbeTimeoutMs()`, which is 5 s times the same scale that `versionProbeTimeoutMs()` already reads (1 when unset). The test file's existing `beforeEach` stub raises that scale from 5 to 15, because the version-probe test also failed at its scaled 10 s limit in the same runs.

## Decision-point inventory

- `codexSupportsHookTrustBypass` — modify — only the probe deadline changes; the fail-closed result and the per-path cache are unchanged.

## 1. Over-block

None added. In production the help probe limit stays 5 s and the version probe limit stays 2 s, since nothing sets the scale variable.

## 2. Under-block

None added. A probe that times out still answers false (no hook-trust flag, older model), the safe side.

## 3. Level-of-abstraction fit

The deadline is set where the probe runs and reuses the one scale knob the file already has, rather than adding a second variable.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change produces no new signal or authority; it changes a probe deadline.

## 4b. Judgment-point check

No judgment point. The deadline is a fixed number derived from an existing environment knob.

## 5. Interactions

- Under the test scale of 15 the version probe waits up to 30 s and the help probe up to 75 s, only when a fixture is actually slow; a responding fake answers in milliseconds. The three-probe Gpt61Sol test stays under the 120 s vitest test limit even if every probe ran to its deadline.
- The stuck-binary tests set the scale to 1 themselves and keep their 4 s elapsed assertions, so the give-up path is still checked at production speed.
- The scale is read at call time, and values above 20 are capped, so a stray setting cannot stretch the help probe beyond 100 s.

## 6. External surfaces

None. No route, message, config default or file format changes.

## 7. Multi-machine posture

Machine-local by nature: each process probes its own Codex binary. Nothing replicates.

## 8. Rollback cost

Revert the two files and ship the normal patch update. No state or migration.

## Conclusion

Production behaviour is byte-for-byte the same deadline (5 s help, 2 s version). Test fixtures get enough room to survive a loaded verifier, and every assertion is unchanged.

## Screen

Mini screen to be run by Turns on this exact code tree (whole tests/unit/codexCapabilities.test.ts plus lint and tsc); follows car 19 per Chief 1bf7a935.

## Second-pass review

**Reviewer:** echo-increasing-throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message 1cd46d48-9d48-4838-858f-f176110da930, harm-only, one round: "production defaults stay at 5 s for --help and 2 s for --version, scaling is capped at 20, and timeout/error still fails closed."

# Side-Effects Review — Three load-sensitive integration tests scale their waits

**Version / slug:** `load-scaled-test-waits`
**Date:** `2026-12-10`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: three integration tests used fixed short waits and leases that a busy verifier overran, so they failed under load and passed alone, and main went red — surface: tests/integration (timed-sync-log, passkey-browser-fixture, telegram-origin-test-groups)`

Tier 1, tests only, reversible.

## Summary of the change

Each file now takes its waits from the existing shared test-load setting (`tests/helpers/loadScale.ts`, default 3). timed-sync-log's local 250 x 20 ms loop becomes the shared `waitFor(ok, 5_000, 20)`, which scales and throws on timeout. passkey-browser-fixture passes `scaled(20_000)` as the fixture's per-command DevTools timeout (the browser class clamps it at 30 s) and scales the case limit. telegram-origin-test-groups scales the first case's lease with its pause fixed at twice the lease, scales the second case's pause and lease together (capped), asserts the simulated renewal error was exercised, and scales both case limits.

## Decision-point inventory

None in product code. Test-side only.

## 1. Over-block

None.

## 2. Under-block

A scaled wait can let a slower real regression pass where a fixed wait would have caught it. The cases that test a bound keep the bound's ratio (pause twice the lease), so they still fail if the worker stops renewing; the polling waits only wait longer for the same condition.

## 3. Level-of-abstraction fit

Uses the suite's one existing load helper; adds no new helper.

## 4. Signal vs authority compliance

Not applicable: tests only.

## 5. Interactions

The cases take longer to fail when something is really broken (up to the scaled limits). The telegram-origin pairs stop growing at their caps so their pauses stay inside the broker's own 60 s deadline.

## 6. External surfaces

None.

## 7. Rollback cost

Revert the three test files.

## Screen

Screen by Turns on this exact code tree: the three integration files (one real-Chrome file) plus lint and tsc.

## Second-pass review

**Reviewer:** echo-scaling-the-test-line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message 23bf5011-134c-4026-b63a-8ebdff5e11bd, harm-only, one round: "The waits remain bounded: Chrome operations clamp at 30 seconds, the claim-renewal pauses cap below the broker 60-second budget, and the first lease case keeps its pause at twice the lease. The transient-renewal case preserves its original pause-to-lease ratio up to its caps and now asserts the renewal path ran. timed-sync uses the shared scaled wait without changing the assertions. I found no concrete harm."

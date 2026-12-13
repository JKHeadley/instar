# Side-Effects Review — Short canary startup wait for the end-to-end test

**Version / slug:** `canary-test-short-cooldown`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: an end-to-end test waiting out two real 60-second canary startup delays — surface: test-only startup wait option on the telegram-origin canaries`

Tier 1, reversible code change. Tests are authored but not run because the coordinator owns the test slots.

## Summary of the change

OriginDetectorCanary gains an optional startupDelayMs; OriginNativeCanaryLane gains an optional third constructor argument with the same meaning; bootTelegramOrigin gains an optional canaryStartupDelayMs passed to both. Each default is the existing 60,000 milliseconds, and no production caller sets it. The end-to-end canary test and its fixture helper pass scaled(2_000). The real 60-second floor stays proven by the fake-timer scheduling unit test, which constructs the classes without the option.

## Decision-point inventory

- `OriginDetectorCanary.start` — modify — first automatic cycle waits the option or 60s.
- `OriginNativeCanaryLane.start` — modify — same.
- `bootTelegramOrigin` — pass through — forwards the optional value; no default change.

## 1. Over-block

None. A value outside 1 to 60,000 is refused at construction with a fixed error code; production passes nothing, so it cannot hit that refusal.

## 2. Under-block

A caller could pass a short wait in production and speed up the first automatic probe after each boot. No production caller does, the option is documented as test-only, and the upper bound keeps it from ever exceeding the existing floor. Recurrence after each run still uses the configured interval, which keeps its own 60-second minimum.

## 3. Level-of-abstraction fit

The wait lives in each canary class, so the seam is a constructor option there, matching the existing test-only now, timeoutMs and cleanupTimeoutMs seams.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change produces a signal consumed by an existing smart gate.

Canary results are diagnostic health only; the change alters when a test's first diagnostic runs, not what it may authorize.

## 4b. Judgment-point check

No judgment point is added; the option is a bounded number.

## 5. Interactions

- The self-action registry models for both controllers describe the 60-second startup wait; that remains true for every production boot.
- The integration test that shares the fixture helper calls it without the new argument and keeps the 60-second default.
- The process-wide spies in the end-to-end file are unchanged, so its cases still do not run together.

## 6. External surfaces

None. No route, config key, message or stored state changes.

## 7. Multi-machine posture

Machine-local; nothing is shared or replicated.

## 8. Rollback cost

Revert the five files and ship the normal patch update. No data or agent state is involved.

## Conclusion

A bounded test-only seam that cuts an estimated 100 to 110 seconds from one end-to-end test, with production behaviour byte-identical and every case and assertion kept.

## Screen

Screen by Turns on this exact code tree: tests/e2e/telegram-origin-detector-canary.test.ts, tests/unit/telegram-origin-canary-scheduling.test.ts, every test file importing tests/helpers/originDetectorBoot.ts or src/telegram-origin/TelegramOriginBoot.ts, OriginDetectorCanary or OriginNativeCanaryLane, lint and tsc.

## Second-pass review

**Reviewer:** echo-increasing-throughput (echo-increasing-throughput, a peer session, not the author's subagent). CONCUR, message 2272acd7-0a3d-4a9f-8bdc-902076721a39, harm-only, one round: "I checked both canary defaults remain 60,000 ms, both seams reject values outside 1..60,000, and the unit scheduling test still covers the real 59,999/60,000 ms boundary without overrides. The production boot call sites in server.ts and TelegramLifeline.ts do not pass canaryStartupDelayMs, and the only constructors are inside bootTelegramOrigin. The two E2E cases intentionally pass the scaled shorter delay. I found no concrete production-timing harm."

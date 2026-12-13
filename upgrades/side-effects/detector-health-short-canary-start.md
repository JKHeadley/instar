# Side-Effects Review — The detector health test starts its canary after a few seconds instead of 60 s

**Version / slug:** `detector-health-short-canary-start`

**Change class:** no-behaviour-change — test only: tests/integration/telegram-origin-detector-health.test.ts boots the detector fixture with the existing test-only canary startup wait (scaled 2 s) instead of the production 60 s floor; no shipped file changes

## What changes

The test boots a real Telegram origin detector and waits for its first owned-contracts canary to pass before checking the operator health route. The canary's first run waits a fixed 60 s after boot in production, and this test kept that wait, so most of the file's 62.1 s on the Studio (run 9e1a4e7d, 13 Dec) was that fixed wait. The canary already has a test-only startup option (`startupDelayMs`, 1 to 60,000 ms, never set in production), exposed by the fixture as `canaryStartupDelayMs`; the e2e detector canary test uses it with `scaled(2_000)`. This test now does the same. Every assertion is unchanged: the canary state is still checked as pending right after boot, the route must still report a real pass, the config-invalidation check and the no-new-origin-rows check still run.

## Decision-point inventory
- Canary first run: 2 s times the load scale after boot (6 s at the default scale of 3) instead of 60 s, test only.
- Every assertion: unchanged.

## 1. Over-block
None: no shipped code changes.

## 2. Under-block

The production 60 s floor is no longer exercised by this file. It is not what this test proves, and the e2e canary test uses the same option. The pending check right after boot still holds because the first request is made immediately and the wait is about 2 s (scaled up under load), as in the e2e test.

## 3. Level-of-abstraction fit
Uses the existing fixture option, no new seam.

## 4. Signal vs authority compliance
No signal or authority changes.

## 5. Interactions
None outside this test file.

## 6. External surfaces
None.

## 7. Multi-machine posture
None; test only.

## 8. Rollback cost
Revert one test file.

## Evidence

Studio run 9e1a4e7d (main 62c15b6d, 13 Dec 00:13 PST): this file took 62.1 s for its one test. Expected saving about 54 s at the default load scale of 3 (startup wait 6 s instead of 60 s; 58 s only at scale 1), ESTIMATE until a before-and-after screen. A load scale above 30 would exceed the canary's 60 s limit and fail at boot.

Measured on the Mac Mini (13 Dec 2026, focused screens 975 on main 3113d625 and 977 on this tree, both green, one test passed): 62.4 s to 8.1 s, 54.3 s saved. Narrow tsc green (977).

## Seen before

Searched: canaryStartupDelayMs | detector canary startup (tests on main 3113d625, 2026-12-13)
Found: 2026-12-13, on main 3113d625: tests/e2e/telegram-origin-detector-canary.test.ts already boots with canaryStartupDelayMs scaled(2_000); no earlier change to this integration test's startup wait.
Differs: applies the same option to the integration health-route test.

## Second-pass review

**Reviewer:** Increasing Throughput, an independent session that wrote none of this change, 13 Dec 2026 09:21 PT: CONCUR for screening on tree fd923184 over 3113d625 (source review): boot starts both timers immediately before returning; the fixture keeps real detector work and all HTTP, privacy, invalidation and no-new-row assertions; a unit scheduling test separately pins the 60 s floor; slow setup could still fail the pending check if the timer fires first, and no false pass was found. Its timing note (default scale 3, so 6 s and about 54 s saved) is applied in this tree, which changes only the record, release note and a code comment.

# Side-Effects Review — the verifier's restart-pause test judges on one clock

**Version / slug:** `verifier-test-one-clock`

**Change class:** correction — corrects: observed: the Studio main check on 255adb62 (12 Dec 2026, green 09:15:00 PT) retried tests/unit/localVerify/LocalVerifyService.test.ts twice in isolation; the failing test, 'through the real AutoUpdater: once the restart is deferred only for a running verify, the next queued verify does not start', expected one spawned verify at line 4815 and got two — surface: one test in LocalVerifyService.test.ts

## Summary of the change

Test file only; no src file changes.

- `tests/unit/localVerify/LocalVerifyService.test.ts`: the test drives the real AutoUpdater on the real clock (a real 2 s sleep in its restart path, then a 25 ms poll of up to 5 s for `restart-requested.json`), while the verifier under test runs on the file's fake clock, frozen at the test's start. The verifier pauses on a planned restart only when the request's `requestedAt` is no more than `FUTURE_CLOCK_SKEW_MS` (5 s, `src/core/plannedRestartDelivery.ts`) ahead of its own now (`src/core/PlannedRestartVerifyGuard.ts`, `plannedRestartVerifyState`). When the real steps took over 5 s on a loaded machine, the request read as from the future, nothing paused, and PR 2 started. After the request file appears, the test now brings the verifier's clock up to the real clock (`s.advance(Math.max(0, Date.now() - s.now()))`) before the tick it judges. Then the request is never ahead of the verifier, which is the production relation. `setup()` also returns `now: () => t` (read-only) for that line. Harm prevented: a false red that costs a full main-check retry.

## Product check (the Chief asked, 09:18 PT)
In production the verifier's now is `Date.now()` (`LocalVerifyService.ts`, `seams.now ?? (() => Date.now())`), and the updater stamps `requestedAt` with `Date.now()` before the verifier can read the file, so on one machine and one clock the request is never ahead and the pause always applies. The file is never shared between machines. Not a product fault.

## Fit
Same class as #4618 (a test whose result depends on how long real steps take). The other files on today's retried list were checked for the same mix of a real clock and a frozen one: none mixes them (the one candidate, conversation-graph-suggestion-accept, mocks Date.now consistently, and its fixed-budget retry was fixed in #4618).

## Self-action

unbounded-self-action: n/a. Test-only change; no src file, timer, retry or action is added.

## Seen before

Searched: LocalVerifyService test restart deferred AutoUpdater frozen clock | FUTURE_CLOCK_SKEW_MS test (the day's flake-class record and #4618)
Found: 2026-12-12 merged (#4618) (six retried tests wait for the condition instead of a fixed time); the test's own comment (a fixed 50 ms wait for the request file replaced by a poll, 2026-11-13)
Differs: #4618 did not touch this test; the 2026-11-13 change fixed the wait for the file but not the clock the verifier judges with.

## Second-pass review

**Reviewer:** Throughput (echo-increasing-throughput), reader named by the Chief 09:18 PT, an independent session that wrote none of this change, 12 Dec 2026 09:22 PT: CONCUR on exact tree 4640cb3c: "The fake service clock was aligned only before the updater's real wait. Re-aligning it once the request exists makes the 5-second future guard judge the file on the updater's clock. The assertions still require PR 2 to remain queued with the old updater and to start with a fresh one." Static read and diff check only; the Mini screen carries the behavioural evidence.

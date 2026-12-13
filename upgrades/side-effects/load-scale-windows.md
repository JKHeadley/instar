# Side-Effects Review — stretch test-set time windows with the load scale

**Version / slug:** `load-scale-windows`

**Change class:** correction — corrects: observed: on 12 Dec 2026, 10 of 13 passing Studio main checks needed a failed file run again alone (19 occurrences in 18 files), and ten of those were real-clock windows a test sets for the code under test, which a loaded full run overran (realtime-lifecycle lease at 15:47Z, presence-proxy tiers at 14:22Z, detector-canary-cleanup at 15:47Z, telegram-origin-worker-recovery at 11:41Z, nuke-c-min CLI timer at 12:25Z) — surface: test time windows not covered by tests/helpers/loadScale.ts

## Summary of the change

Test files only; `tests/helpers/loadScale.ts` itself is unchanged. At `INSTAR_TEST_LOAD_SCALE=1` every value equals main's; at the default 3 none is smaller.
- `tests/e2e/realtime-lifecycle.test.ts`: lease TTL `scaled(200)` in both coordination instances; the expiry wait `scaled(300)`, so it stays 1.5x the TTL.
- `tests/e2e/presence-proxy.test.ts`: `__dev_timerMultiplier: 0.01 * testLoadScale()`, so the three tier marks keep their order and ratios (600/3600/9000 ms at scale 3). The waits tied to them are scaled with the same factor: the two "never fires" waits must outlast Tier 1, the duplicate-check settle stays inside the Tier 1 to Tier 2 gap, and the slow stub still finishes after Tier 3. Its waitFor ceilings were already stretched by waitDeadlineMs, and the e2e test timeout is 120 s.
- `tests/unit/telegram-origin/detector-canary-cleanup.test.ts`: cleanup deadline `scaled(1000)` and parent stall `scaled(1200)`, so the stall still outlasts the deadline.
- `tests/integration/telegram-origin-worker-recovery.test.ts`: request and stall deadlines scaled together (the store refuses a stall deadline below the request deadline); the ready wait becomes `31_000 + scaled(4000)`, worst case about 64 s, under the 120 s test timeout.
- `tests/e2e/nuke-c-min.test.ts`: the CLI timer is `waitDeadlineMs(30_000, testTimeout / 2)`, so the two CLI runs one test makes still report "CLI timed out" before the test timeout.
- `tests/unit/test-fixed-wait-ratchet.baseline.json`: presence-proxy's counted fixed waits go from 7 to 4 (total 337 to 334). This is NOT a removal of waits: the same three sleeps remain, now marked `fixed-wait-ok` with their reason. Each is an observation window that proves something does NOT happen (Tier 1 does not fire; no duplicate fires), so there is no condition to poll for.

Not changed, and why: conversation-graph-suggestion-accept (main already has a 2000 ms budget and a 10 s bound), deadlineExec (already 20 s; its other windows assert a timeout fires within a limit, so stretching them would change what they prove), feedback-execute-lifecycle (#4612 already waits up to 30 s and fails naming the last status).

Harm prevented: a clean change gets a red first pass on the main check, loses its clean reference, and costs a rerun.

## Decision points
- **What each test proves is kept:** every scaled pair keeps its order; no assertion about a timeout firing within a limit was stretched.
- **Test-only:** no product code, so no product timing changes.
- **No helper change:** loadScale.ts is untouched, so no other importer changes behavior.

## Self-action
unbounded-self-action: closed. Tests only.

## Signal vs authority
No change.

## Multi-machine posture
Every verify machine reads the same INSTAR_TEST_LOAD_SCALE default.

## Rollback cost
Revert the commit, or set INSTAR_TEST_LOAD_SCALE=1 for today's timing.

## Scaling HOLD answered (12 Dec 2026, 15:08 PT)

Scaling the Test Line held tree 5aa4bdc2 on two points, both fixed:
1. **No upper bound:** loadScale.ts has no maximum, so at a large INSTAR_TEST_LOAD_SCALE the Telegram ready wait alone passed 120 s. Every window this change stretches now uses its own factor capped at 5 (Telegram, presence-proxy, realtime-lifecycle, detector-canary-cleanup; nuke-c-min was already capped by the test timeout). Paired numbers share one factor, so the request/stall ratio, the tier order and the stall-past-deadline order hold. Worst cases at the cap: Telegram about 51 s ready wait plus 15 s of held retries; presence-proxy Tier 3 at 15 s with a 17.5 s slow stub; realtime 1.5 s; canary 6 s stall. All are inside 120 s.
2. **Hidden fixed waits:** the three presence-proxy sleeps were only uncounted because the ratchet's matcher ignores expressions. They are now marked fixed-wait-ok with the reason (observation windows), and the record says plainly they remain.

## Seen before

Searched: loadScale | scaled( | waitDeadlineMs | fixed-wait-ok (tests/helpers, the five files, this week's retried files)
Found: tests/helpers/loadScale.ts (shared waitFor deadlines stretched by one factor after polled conditions missed a fixed 5 s deadline under load), and earlier per-file widenings in detector-canary-cleanup (100 ms to 1000 ms, 17 Nov) and telegram-origin-worker-recovery (200 ms to 2000 ms, 29 Nov)
Differs: those stretched wait ceilings, or widened one window by hand once. This change applies the same load scale to the windows a test sets for the code under test, with paired numbers scaled together, so the next loaded run is covered without another hand widening.

## Second-pass review

**Reviewer:** Scaling the Test Line, an independent session that wrote none of this change, 12 Dec 2026 15:10 PT: CONCUR on exact tree 7ecb3427 (after a HOLD on 5aa4bdc2, answered above).

> Capped paired scales fix the timeout issue, three observation sleeps are explicitly exempted and documented, and nuke cap unchanged. Diff check clean; runtime pending.

## Push refusal and the bound by the per-test limit (12 Dec 2026 15:51 PT)

The first commit of tree d80d3349 was refused at push. The push config (`vitest.push.config.ts`) runs these files with a 10 s per-test limit, not the full run's 120 s, and two stretched windows overran it at the default scale of 3:
- `telegram-origin-worker-recovery`, "holds during the stall": the stall deadline became 12 s, the test timed out at 10 s, and the store's deadline then fired after the test had ended.
- `presence-proxy`, "a late, busy check": the 3.5 s slow stub and the tier marks at 3x passed 10 s. The Tier 3 cases were already at 9 s.

Change: every stretched window in this car now takes its factor as `max(1, min(scale, 5, 0.6 x the running config's per-test limit / the test's own length at 1x))`, read through the existing `currentTestTimeoutMs()` helper (the helper itself is unchanged, so no other importer is affected). A stretched window therefore uses at most 60% of whichever limit runs it and never outlives its test:

| File | Length at 1x (ms) | Factor under push (10 s) | Factor under the full run (120 s) |
|---|---|---|---|
| presence-proxy | 6000 | 1 (the old 0.01 multiplier) | 3 (5 at most) |
| detector-canary-cleanup | 2500 | 2.4 | 3 (5 at most) |
| realtime-lifecycle | 500 | 3 (5 at most) | 3 (5 at most) |

`telegram-origin-worker-recovery`, the stall case, is handled differently (Scaling HOLD on fc9e3d9d: its ready wait of up to 31 s + 4 s x factor and its 15 s held-retry loop are real bounds that no factor fits into 10 s). It carries an explicit per-test limit of 120 s, the same under both configs, and keeps the plain factor (min(scale, 5)); at the cap its bounds total about 66 s plus requests, inside 120 s.

`nuke-c-min` already used `waitDeadlineMs`, which is bounded by the test timeout; it passed under push and is unchanged.

Screen rule from the Chief (15:51): screen under both the full-run config and the push config before the car goes back to One Decision Card.

**Re-review after the push refusal:** Scaling the Test Line, HOLD on fc9e3d9d (the stall case's real bounds exceed a 10 s limit), then CONCUR on exact tree 65f14b2d, 12 Dec 2026 15:56 PT: "The targeted stall case explicitly gets 120s under either config; max readiness 51s and 15s held-retry window now leave meaningful headroom for requests/setup. No other test timeout changes in this delta. CONCUR for full and push screen."

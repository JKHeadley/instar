# Side-Effects Review — The native hook backlog test drains its parked turns instead of waiting 15 seconds

**Version / slug:** `native-hook-drain-counts-turns`
**Date:** `2026-12-16`
**Author:** `echo (Small Failures builder session on the Studio)`
**Second-pass reviewer:** `Increasing Throughput (non-author; held r1, CONCUR on r2 cfd86f3f; its two wording notes applied after). That review does not cover the idle-reset unit case added on 18 Dec 2026 after an independent review found the idle reset untested; a fresh review of the revised member is requested, no verdict yet.`

**Change class:** correction — corrects: observed: Local Verify run e3144a79 on main 64311b97 (17 Dec 2026 UTC), integration-3: tests/integration/native-hook-events-routes.test.ts "criterion 5b: 5,000 events posted faster than they can be stored leave at most 1,000 pending and count the overflow" failed at its 15 s wait with 18 events pending, and passed twice when re-run alone — surface: one integration test, one new test helper and its unit test

## Summary of the change
Test files only. No production code, limit or timing changes.

1. **tests/helpers/parkedDrain.ts** (new): `runParkedDrain(parked, pending, dispatch, maxIdleInARow = 100)`. It takes parked callbacks one at a time and runs each through `dispatch`, awaiting it, until none is parked.
   - Progress is read from `pending()`, not assumed per callback: a callback that leaves it unchanged counts as idle.
   - 100 idle callbacks in a row throw, so a worker that keeps re-parking without progress ends here. A test time-out alone would not cancel it.
   - A productive callback lowers `pending()`, so productive callbacks need no cap.
   - An error thrown by a callback reaches the caller.
   - Returning with `pending() > 0` means a lost wake-up; the caller asserts on it.
2. **tests/integration/native-hook-events-routes.test.ts**, criterion 5b. It saves the worker's own scheduler before freezing it. Everything after the freeze is in try/finally, which restores that exact function. The backlog is drained with `runParkedDrain`, dispatching through the saved scheduler, so each drain turn runs from the event loop as in production. After that, the test requires pending 0 (with its own message for a lost wake-up) and keeps the existing accounting check. The fixed 15 s `vi.waitFor`, the `drained` call in this case and the unused `vi` import are removed.
3. **tests/unit/parked-drain.test.ts** (new), with a fake worker shaped like drainTurn:
   - one empty turn and then 1,000 one-item turns completes (1,001 callbacks, 1 idle);
   - a lost wake-up returns with the items still pending;
   - persistent no progress throws after 100 idle callbacks in a row;
   - 99 idle, 1 productive, 99 idle, 1 productive completes (200 callbacks, 198 idle), so the cap counts idle callbacks in a row, not in total (added 18 Dec 2026 after an independent review found the idle reset untested);
   - an error thrown by a turn is rethrown.

Unchanged: the 5,000 real HTTP posts through the real server, the 1,000 queue cap, the overflow count, both accounting checks, the real drain turn, processor and storage, and the test's 60 s limit.

## Decision-point inventory
None.

## 1. Over-block
None. A valid drain where a turn takes nothing (its 10 ms budget spent before its first item) still completes: idle turns are capped only when they come 100 in a row.

## 2. Under-block
A drain that stops is still caught, by one of the following:
- a lost wake-up: pending above 0 with nothing parked;
- 100 idle turns in a row;
- the 60 s case limit, for a drain that progresses but too slowly.

## 3. Level-of-abstraction fit
The test already owns the scheduler (it freezes it). Completion is observed where it is defined: a drain turn re-parks exactly when events remain. The loop is a small helper so its edge cases have their own unit tests.

## 4. Signal vs authority compliance
Not applicable.

## 4b. Judgment-point check (Judgment Within Floors standard)
None.

## 5. Interactions
None outside this test. The drain still writes the same events to the same per-session file. The other tests in the file still drain through the real scheduler and wait with `drained`.

## 6. External surfaces
None.

## 6b. Operator-surface quality (Operator-Surface Quality standard)
None.

## 7. Multi-machine posture (Cross-Machine Coherence)
None.

## 8. Rollback cost
Revert.

## Migration parity
None.

## Seen before

- **Searched:** "native-hook-events-routes" in the Local Verify failure records (likely-failing.json, flaky-history.json, line-episodes.json) and this test's history on main (16 Dec 2026).
- **Found:** flaky-history.json has only this occurrence (17 Dec 2026 00:25 UTC, main 64311b97). On main, the test went from "pending is exactly 1000" to a bound and accounting check (#2980, 8 Nov 2026). It then went from a fixed 0.5 s wait to a 15 s condition wait (#3001, 9 Nov 2026), after 314 were pending at about 0.5 s.
- **Differs:** both earlier changes kept a wall-clock wait for the drain. This one runs the parked turns until none is left, reading progress from the pending count, with no time limit beyond the test's own 60 s.

## Evidence
- Run e3144a79 log (failure-full): "AssertionError: expected 18 to be +0" at native-hook-events-routes.test.ts:310, inside vi.waitFor; two isolation re-runs passed (00:24:59Z and 00:25:12Z). Lane integration-3 ran 2,898 s.
- Is 15 s a product bound? No. The product limits are per turn: at most 50 events or 10 ms (NATIVE_HOOK_DRAIN_MAX_EVENTS, NATIVE_HOOK_DRAIN_MAX_MS), then the next turn is scheduled. The 15 s was chosen by the test (#3001).
- Is there an observable completion signal? The ingest exposes only `pending` and `snapshot()`; it has no drained event or promise, and `draining` is private. In this test the parked list is the signal: drainTurn schedules a next turn if and only if events remain.
- A drain turn can take nothing: it checks its 10 ms budget before its first item, so a pause of 10 ms or more between its start and that check makes an empty turn that re-parks. A dequeued event may count as failedProcessing rather than stored.
- Not proven: whether the drain was still progressing when the 15 s expired, and what made it slow. Each event is stored by a synchronous file append, with a trim rewrite each time the session reaches its per-session cap.

## Checks
The first four checks are evidence for the original revision, before the idle-reset case was added.
- narrow-typecheck on the three files: 0 errors, 0 in imports, 0 global.
- Fixed-wait ratchet: 0 in each of the three files (0 before in the integration file).
- The helper's four cases were run outside the test runner with a stand-alone driver, matching the unit test: 1,001 callbacks with 1 idle and pending 0; 0 callbacks with 10 pending; a throw after 100 idle in a row; the turn's error rethrown.
- git diff --check clean.
- The fifth unit case (idle reset, added 18 Dec 2026) has not been run. Before credit it must pass, and a copy of the helper with the reset deleted must fail it.
- Not run by the author: the test files themselves. They run only in Turns' screen.

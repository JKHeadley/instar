# Side-Effects Review — timed-sync-log waits for the recorder's place to be freed

**Version / slug:** `timed-sync-place-freed`

**Change class:** correction — corrects: observed: tests/integration/timed-sync-log.test.ts failed its first pass on the Studio main check of 82943301 (12 Dec 2026), waiting 15 s for a row that, by the code, the recorder drops when its one place is still held (the race is proven possible; the timing of that run is inferred) — surface: SyncCallRecorder stats() gains a read-only pending count; the test waits on it

## Summary of the change

- `src/monitoring/SyncCallRecorder.ts`: `stats()` also returns `pending`, the places held by lines whose write has not settled (both kinds added). It reads two counters; nothing is written and no decision reads it.
- `tests/integration/timed-sync-log.test.ts`: the stack-formatter case (maxPending 1) waits for `rows().length === 1 && rec!.stats().pending === 0` before it records `X.after`. The final assertion is unchanged.

Cause: the bytes are readable after the append's write step, but the place is given back only after the file is closed and the promise chain settles. Under load the test's 20 ms poll saw the row in that gap, recorded `X.after` while the one place was still held, and the recorder dropped it — by design — so the next wait ran to its 15 s ceiling.

Proven and inferred: the code proves this race is possible and gives exactly this timeout; the run log does not establish that the Studio failure hit this exact window (the log holds JSON events only), so the timing of that run is inferred.

Harm prevented: a clean change gets a red first pass on the main check and costs a rerun.

## Decision points
- **No behavior change:** the drop rule and the write path are untouched; `pending` is read-only.
- **Callers of stats():** git grep on origin/main finds only this file's tests and one unit test reading single fields; none asserts the exact shape.

## Self-action
unbounded-self-action: closed. A read-only count and one test wait.

## Signal vs authority
No change.

## Multi-machine posture
None: a per-process counter.

## Rollback cost
Revert the commit.

## Seen before

Searched: timed-sync-log | maxPending | SyncCallRecorder stats (git grep over upgrades and docs on origin/main; the cause file)
Found: 2026-12-10 load-scaled-test-waits (moved this test's fixed 5 s loop onto the shared load-scaled waitFor); 2026-12-10 rerun-budget-per-file (restored this file's alone rerun)
Differs: both treated the wait as too short; this one is a wait for the wrong signal, so a longer wait could never pass — the row was dropped, not late.

## Second-pass review

**Reviewer:** Scaling the Test Line, an independent session that wrote none of this change, 12 Dec 2026: CONCUR on 168802d2. The counter is read-only; the timed place is released in the append chain's finally callback, so one row plus zero pending closes the race before X.after; the drop and ordered-row assertions remain; no exact-shape consumer of stats(). It asked that the record say the code proves the race possible while the log does not establish the run's exact timing, which this record now states. Source review and diff check; Turns screens.

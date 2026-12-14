# Side effects: the restart-holds test moves its fake clock past the 2 s restart pause

**Change class:** correction — corrects: observed: on 14 Dec 2026 Version Compatibility's unit-lane sample put tests/unit/AutoUpdater-restart-holds.test.ts at 16.2 s; six tests await a restart that goes ahead, and the restart's 2 s pause ran in real time because the fake timers follow the real clock (shouldAdvanceTime) — surface: the unit lane runs about 12 s shorter

## Change

Test-only. One helper, `restarted(pending)`, advances the fake clock 3 s and then returns the pending call. The six awaits that reach a restart go through it: the forced restart of a manual apply, the forced restart after install, the already-queued forced restart, "no holds: restarts as before", the overlapping-calls winner, and the fence owner whose restart is requested. Every other await is unchanged, so no hold-path test sees more fake time than before. No product file changes.

## Why it cannot hang or weaken a check

The fake timers still follow the real clock (shouldAdvanceTime kept), so if the advance ever fires before the pause is scheduled, the test only waits the 2 s as before; it cannot hang. The advance is a fixed 3 s, as every other step in this file uses. Assertions are unchanged. The 2 s pause's own behaviour is still exercised: the restart file appears only after it.

## Side effects

- Over-block / under-block: none; no product behaviour changes.
- Level of abstraction: test harness only.
- Interactions: the fixed-wait ratchet counts fixed real waits; this adds none.
- Rollback: revert the one test file.

## Seen before

Searched: AutoUpdater-restart-holds | shouldAdvanceTime | advanceTimersByTimeAsync | "await new Promise(r => setTimeout(r, 2000))" in AutoUpdater (tests, side-effects records, 2026-12-14)
Found: 2026-12-14, Jobs' change to auto-updater-failures.test.ts (28e94b97) for the same 2 s pause in tick-driven restarts.
Differs: that file drops shouldAdvanceTime and advances per tick; this file keeps it and advances only at the six awaits that restart.

## Test and awareness inventory

- Carried: every case in the file, assertions unchanged. Added: none. Removed: none.
- Awareness: none needed (test-only).

## Conclusion

Removes about 12 s of real waiting from the unit lane; no product change.

## Second-pass review

**Reviewer:** Jobs, Projects and One Source of Truth (non-author, the Chief's split), 14 Dec 2026 08:41 PT: CONCUR on tree d0a58434; all six advances wrap restart attempts after any blocker checks, the competing call still sees the fence before the winner advances, and the thirty-minute expiry check and all assertions are intact.

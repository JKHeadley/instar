# Side effects: the steward-restart test moves its fake clock past the 2 s restart pause

**Change class:** correction — corrects: observed: on 14 Dec 2026 Version Compatibility's unit-lane sample put tests/unit/AutoUpdater-steward-restart.test.ts at 8.8 s; four tests await a call that restarts, and the restart's 2 s pause ran in real time because the fake timers follow the real clock (shouldAdvanceTime) — surface: the unit lane runs about 8 s shorter

## Change

Test-only. One helper, `restarted(pending)`, advances the fake clock 3 s and then returns the pending call. The four awaits that reach a restart go through it: the first ordinary gatedRestart in the cooldown case, the steward re-request after the lift, the steward request whose committed listener throws, and applyExactVersion with stewardRestart. The cooldown-dropped request and the two deferred steward requests are untouched, so they see exactly the fake time they saw before. No product file changes.

## Why it cannot hang or weaken a check

The fake timers still follow the real clock (shouldAdvanceTime kept), so if the advance ever runs before the pause is set, the test only waits the 2 s as before; it cannot hang. Assertions are unchanged; the restart file and the returned results are still checked after the pause.

## Side effects

- Over-block / under-block: none; no product behaviour changes.
- Level of abstraction: test harness only.
- Interactions: the fixed-wait ratchet counts fixed real waits; this adds none.
- Rollback: revert the one test file.

## Seen before

Searched: AutoUpdater-steward-restart | shouldAdvanceTime | the AutoUpdater 2 s restart pause (tests, side-effects records, 2026-12-14)
Found: 2026-12-14, the same cause fixed in AutoUpdater-restart-holds and graceful-updates-phase2 (Token Pacing, group 55) and auto-updater-failures (Jobs, group 55).
Differs: same mechanism, a different file.

## Test and awareness inventory

- Carried: every case in the file, assertions unchanged. Added: none. Removed: none.
- Awareness: none needed (test-only).

## Conclusion

Removes about 8 s of real waiting from the unit lane; no product change.

## Second-pass review

**Reviewer:** Jobs, Projects and One Source of Truth (non-author, the Chief's split), 14 Dec 2026 09:01 PT: CONCUR on tree b7c1f5c6; all four calls still return their original result through the helper, the cooldown refusal and the deferred requests are unchanged, and all assertions are intact.

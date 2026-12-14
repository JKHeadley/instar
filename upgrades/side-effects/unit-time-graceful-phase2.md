# Side effects: the graceful-updates phase 2 test moves its fake clock past the 2 s restart pause

**Change class:** correction — corrects: observed: on 14 Dec 2026 Version Compatibility's unit-lane sample put tests/unit/graceful-updates-phase2.test.ts at 13.2 s; six tests await an update check or a manual apply that restarts, and the restart's 2 s pause ran in real time because the fake timers follow the real clock (shouldAdvanceTime) — surface: the unit lane runs about 12 s shorter

## Change

Test-only. One helper, `restarted(pending)`, advances the fake clock 3 s and then returns the pending call. The six awaits that reach a restart go through it: "applyDelayMinutes: 0 applies immediately", "proceeds with restart when no sessions exist", "restarts without gating when no session manager is wired", the idle-session pre-restart notification, the patch-only bump that still restarts, and the manual applyPendingUpdate. In the zero-delay case the test first advances 0 ms and checks the apply already happened, so the restart advance cannot hide an apply moved onto a timer (Jobs' read). Every other await is unchanged: the deferred and coalescing cases see exactly the fake time they saw before. No product file changes.

## Why it cannot hang or weaken a check

The fake timers still follow the real clock (shouldAdvanceTime kept), so if the advance ever runs before the pause is set, the test only waits the 2 s as before; it cannot hang. Assertions are unchanged; the restart file is still checked after the pause.

## Side effects

- Over-block / under-block: none; no product behaviour changes.
- Level of abstraction: test harness only.
- Interactions: the fixed-wait ratchet counts fixed real waits; this adds none.
- Rollback: revert the one test file.

## Seen before

Searched: graceful-updates-phase2 | shouldAdvanceTime | advanceTimersByTimeAsync | the AutoUpdater 2 s restart pause (tests, side-effects records, 2026-12-14)
Found: 2026-12-14, the same cause in AutoUpdater-restart-holds.test.ts (Token Pacing, unit-time-restart-holds) and auto-updater-failures.test.ts (Jobs, 28e94b97).
Differs: same mechanism, a different file; this one keeps shouldAdvanceTime, as restart-holds does.

## Test and awareness inventory

- Carried: every case in the file, assertions unchanged. Added: none. Removed: none.
- Awareness: none needed (test-only).

## Conclusion

Removes about 12 s of real waiting from the unit lane; no product change.

## Second-pass review

**Reviewer:** Jobs, Projects and One Source of Truth (non-author, the Chief's split), 14 Dec 2026 08:45 PT: CONCUR on tree 1b8ec4a1; five sites concurred on first read, and the zero-delay case was changed on Jobs' read so the apply is checked before the restart advance.

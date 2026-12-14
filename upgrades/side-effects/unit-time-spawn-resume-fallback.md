# Side effects: the spawn resume-fallback test moves past the 3 s readiness delay on a fake clock

**Change class:** correction — corrects: observed: on 14 Dec 2026 Turns' per-test times (Laptop receipts/tpt-20261214) put three cases of tests/unit/spawn-resume-fallback.test.ts at about 3.0 s each (3050, 3041, 3037 ms), each sitting out SessionManager.waitForClaudeReady's fixed 3 s startup delay in real time; and the two "does not retry" cases read "no resume failure" after only 200 ms, before that probe had run — surface: the unit lane runs about 9 s shorter, and the two negative checks now look after the probe has really run

## Change

Test-only. Fake timers that still follow the real clock (shouldAdvanceTime) turn on after the manager is built and off first in afterEach. One helper, `advanceUntil(cond, maxMs)`, moves the fake clock in 100 ms steps until the condition holds, bounded by the same limits the old real-time waits used (5 s, 5 s, 15 s), then requires the condition. The three slow cases use it in place of the real-time waitFor. The two "does not retry" cases advance 4 s instead of waiting 200 ms of real time, so the readiness probe (3 s delay) has really run before they check that no resume failure fired. No product file changes.

## Why it cannot hang or weaken a check

The clock still follows real time, and every advance is bounded; a condition that never holds fails at its old limit. The positive assertions are unchanged. The two negative checks are stronger: before, 200 ms was shorter than the probe's own 3 s delay, so "no resume failure" held whatever the code did. Timers left pending at the end of a case are dropped with the fake clock, so a case's background readiness work cannot run into the next case (the degradation case's comment worried about exactly that).

## Side effects

- Over-block / under-block: none; no product behaviour changes.
- Level of abstraction: test harness only.
- Interactions: the fixed-wait ratchet counts fixed real waits; two 200 ms waits are removed, none added.
- Rollback: revert the one test file.

## Seen before

Searched: spawn-resume-fallback | waitForClaudeReady | "setTimeout(r, 3000)" | fixed-wait-ok (tests, side-effects records, 2026-12-14)
Found: 2026-12-14, the same real-time-delay class fixed today in the AutoUpdater restart tests (groups 55, 56) and the owner-dialog caller test (group 54).
Differs: this delay is the readiness probe's startup sleep, and this change also makes two negative checks wait past it.

## Test and awareness inventory

- Carried: every case in the file; positive assertions unchanged; the two negative checks now run after the probe. Added: none. Removed: none.
- Awareness: none needed (test-only).

## Conclusion

Removes about 9 s of real waiting from the unit lane and makes two "nothing happened" checks meaningful; no product change.

## Second-pass review

**Reviewer:** Jobs, Projects and One Source of Truth (non-author, the Chief's split), 14 Dec 2026 09:30 PT: CONCUR on tree 25cdd91f, after one HOLD (line 165: resumeFailed fires before the cleanup and the fresh spawn, so the bounded condition now also requires a fresh new-session without --resume); the 4 s advances cover the first probe.

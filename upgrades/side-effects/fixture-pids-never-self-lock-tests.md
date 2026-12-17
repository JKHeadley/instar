# Side-Effects Review — Five lock and enrollment tests: fixture pids never the test's own process

**Version / slug:** `fixture-pids-never-self-lock-tests`
**Date:** `2026-12-16`
**Author:** `echo (Small Failures builder session on the Studio)`
**Second-pass reviewer:** `Increasing Throughput (non-author), CONCUR 2026-12-16`

**Change class:** correction — corrects: observed: a read of 15 test files (2026-12-16) found five whose fixed fixture process ids reach a "that is my own process" check (ResumeQueue lock liveness, SingleInstanceLock release and the dead-holder test seam, browser enrollment target check); if the OS hands the test worker that same id, the test outcome changes — surface: fixture process ids in five unit test files plus one shared test helper

## Summary of the change
New tests/helpers/fixturePid.ts: `fixturePid(n)` returns n, or n + 100 000 (repeated) while it equals process.pid or process.ppid. Every fixed holder pid literal in these files goes through it, consistently in written locks, alive sets and predicates, and expected values; comments are unchanged; intentional own-process uses keep process.pid.
- tests/unit/reaper-open-work-revival-d2.test.ts: 4242, 99999.
- tests/unit/reaper-open-work-revival-d3.test.ts: 4242, 99999, 5001, 5002.
- tests/unit/resume-queue.test.ts: 12345, 999999.
- tests/unit/single-instance-lock.test.ts: 12345, 4040, 777777, 987654 (999_999 passed to readPidStartedAt with an injected false probe is left as is: not exposed).
- tests/unit/telegram-origin/browser-enrollment.test.ts: 912345.

## Decision-point inventory
None.

## 1. Over-block
None.

## 2. Under-block
Ten candidates read as not exposed are unchanged. The semaphore test file keeps its own reviewed copy of the helper (separate change).

## 3. Level-of-abstraction fit
One shared test helper; no production change.

## 4. Signal vs authority compliance
Not applicable.

## 4b. Judgment-point check (Judgment Within Floors standard)
None.

## 5. Interactions
None: the values differ only when they would equal the test's own pid or its parent's.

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

- **Searched:** the five files and their sources at main 238e13b2.
- **Found:** (searched 2026-12-16) no earlier failure of these five files from a pid collision: none found. The same class appeared on 2026-12-16 in the semaphore gate-4 case. In the code, `pid !== process.pid && pidAlive(pid)` at ResumeQueue.ts:1175, `rec.pid !== process.pid` at SingleInstanceLock.ts:420, `candidate.pid === process.pid` at OriginBrowserEnrollment.ts:49, and the single-instance-lock test's default alive set `[process.pid]`.
- **Differs:** fixture pids can no longer equal the test process.

## Evidence
macOS hands out pids up to 99 998, so the six-digit fixtures can collide only on hosts with a larger pid range; the four- and five-digit ones (4040, 4242, 5001, 5002, 12345) can collide on macOS.

## Checks
- narrow-typecheck on the six files: 1 error, at d2 line 411 (`OpenMode | undefined`), an untouched line; the same error is on main 238e13b2. Nothing new.
- Fixed-wait ratchet: no wait added.
- Not run by the author: the test files. They run only in Turns' screen.

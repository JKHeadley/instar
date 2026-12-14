# Side-Effects Review — job-portable-bundle full-size case: per-call helper times and a launch cap

**Version / slug:** `bundle-case-timing`
**Date:** `2026-12-13`
**Author:** `Echo (Small Failures)`
**Second-pass reviewer:** `Version Compatibility (non-author) — HOLD 21:05 on blob 50332190 (a 30 s per-call limit fails where the shared budget rightly passed), CONCUR 21:06 on blob 7650a3e1`
**Change class:** correction — corrects: observed: on 5 Dec 2026 (#4303) and 13 Dec 2026 at 13:22 (#4680) and 19:55 (#4692), all on the M5, job-portable-bundle.test.ts's full-size case failed a full run with 'spawnSync python3 ETIMEDOUT', and no run recorded whether one helper call stalled or many were slow, so the budget could not be set from evidence — surface: one test file, tests/unit/job-portable-bundle.test.ts

## Summary of the change

Test file only. The full-size case keeps its shared 300 s helper deadline exactly as on main: inside that case each helper call gets the time left of it (the file's 60 s limit is the default for its other cases), and a call started after the deadline is refused at once. It adds: a record of each helper call's duration inside the case; the case's wall time and those per-call times in its three assertion messages; a print of both when the case ends, pass or fail; and a cap of 32 helper launches, past which a launch is refused with ELAUNCHCAP (the product turns that into its usual refusal, so the case fails by name). The failing install's check now runs the call in a try/catch first, so its message shows the times after the call, and asserts the same 'journal-failure' text.

**Proportion:** measurement for a recurring red; no change to what makes the case pass except the launch cap. How time is budgeted is decided on 14 Dec from the printed times (Chief, 21:05:50).

## Decision-point inventory

- The launch cap is the one new pass/fail point. About 18 launches by a read of the code on main (Version Compatibility, 21:05), so 32 leaves about 1.8x room. The restore revision adds no launches to this case (same read).

## 1. Over-block

- The case fails if a product change pushes it past 32 launches. That is the intent: an unbounded call count shows as a named failure, not a slow run.

## 2. Under-block

- None added. Inside the case, a hanging call or a run of slow calls still fails when the shared 300 s runs out, as on main.

## 3. Level-of-abstraction fit

The timing lives in the test's existing child_process mock, which already decides each helper call's limit.

## 4. Signal vs authority compliance

Signal only, apart from the launch cap, which only refuses.

## 5. Interactions

- No product code changes. The mock still passes the product's own call through unchanged apart from the timeout, as before.
- The print goes to the test's console output, which the screen logs keep.

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable: a test file.

## 8. Rollback cost

Revert the commit.

## Conclusion

The next red in this case names whether one helper call stalled or many were slow, and the budget can then be set from measured times.

## Seen before

Searched: job-portable-bundle shared helper deadline | full-size case ETIMEDOUT per-call timing (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-11-28, #4097 (a74e7f46) added the shared 300 s case deadline after 8 failures in a week on commits already carrying the 60 s per-call limit; 2026-12-13, #4692 failed the same case on the M5, with whether the budget ran out unrecorded (Chief 20:50:08)
Differs: this change records per-call times and caps launches; it does not change either limit.

## Second-pass review

Reviewer: Version Compatibility (non-author), 13 Dec 2026 21:06 PT: CONCUR on tests/unit/job-portable-bundle.test.ts blob 7650a3e14540dbc20266502bcc6fdc81f7aafc13, read against the Chief's 21:05:50 description by diff against main 7f8719d7: the shared 300 s budget, HELPER_TIMEOUT_MS, the time-left logic and the case timeout are byte-unchanged (clarified 21:07: the 60 s value is the default for helper calls outside the full-size case; inside it, every call's timeout is the time left in the shared 300 s budget, so one call there can use what remains of the 300 s and does not fail at 60 s); the launch cap of 32 is safe (about 18 launches by the code; the restore revision adds none here); the try/catch checks the same 'journal-failure' text. Notes, not holds: a call refused after the deadline is not in the printed list (the case time shows the overrun); per-helper times exist only on trees that carry this file. Earlier hold: 21:05 on blob 50332190 (a 30 s per-call limit would fail where the shared 300 s budget rightly passed, given #4097's single calls past 60 s).

## Class-Closure Declaration

Class: a recurring test red whose failure message cannot tell a stall from a slow host. Closed for this case: every pass and fail prints per-call times. Other cases in the file make few helper calls and keep their 60 s per-call limit.

## Evidence pointers

- tests/unit/job-portable-bundle.test.ts, the full-size case; three timed runs of this file in the group screen print the case's wall time and per-call helper times.
